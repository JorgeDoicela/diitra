using System;
using System.Collections.Generic;
using System.IO;
using System.Security.Claims;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using diitra_api.Controllers;
using diitra_application.Help;
using diitra_application.Help.DTOs;
using diitra_domain.Identity.Enums;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Moq;
using Xunit;

namespace diitra_tests.Controllers;

[Trait("Category", "Unit")]
public sealed class HelpVideosControllerTests : IDisposable
{
    private readonly string _tempDir;
    private readonly Mock<IHelpVideosService> _serviceMock;
    private readonly HelpVideosController _controller;

    public HelpVideosControllerTests()
    {
        _tempDir = Path.Combine(Path.GetTempPath(), $"diitra_help_ctrl_{Guid.NewGuid():N}");
        Directory.CreateDirectory(_tempDir);
        _serviceMock = new Mock<IHelpVideosService>();
        _controller = new HelpVideosController(_serviceMock.Object);
        SetUser(isAdmin: false, role: RbacRoles.Docente);
    }

    public void Dispose()
    {
        try
        {
            if (Directory.Exists(_tempDir))
                Directory.Delete(_tempDir, recursive: true);
        }
        catch
        {
            // Ignorar limpieza temporal
        }
    }

    private void SetUser(bool isAdmin = false, string? role = null, bool isSuperAdmin = false)
    {
        var claims = new List<Claim> { new(ClaimTypes.Name, "docente.ejemplo") };
        if (!string.IsNullOrEmpty(role))
            claims.Add(new Claim(ClaimTypes.Role, role));
        if (isAdmin)
            claims.Add(new Claim(ClaimTypes.Role, RbacRoles.Admin));
        if (isSuperAdmin)
            claims.Add(new Claim("es_super_admin", "true"));

        _controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(claims, "Test"))
            }
        };
    }

    [Fact]
    public async Task GetByRoute_EmptyRoute_ReturnsBadRequest()
    {
        var res = await _controller.GetByRoute("   ", CancellationToken.None);
        Assert.IsType<BadRequestObjectResult>(res);
    }

    [Fact]
    public async Task GetByRoute_ValidRoute_NormalizesRolesAndReturnsOk()
    {
        SetUser(isAdmin: true, role: RbacRoles.RevisorExterno, isSuperAdmin: true);
        _serviceMock
            .Setup(s => s.GetVideosByRouteAsync("/dashboard", It.IsAny<IReadOnlyCollection<string>?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<HelpVideoDto> { new() { Id = "v1", Title = "Intro" } });

        var res = await _controller.GetByRoute("/dashboard", CancellationToken.None);
        var ok = Assert.IsType<OkObjectResult>(res);
        var list = Assert.IsType<List<HelpVideoDto>>(ok.Value);
        Assert.Single(list);

        SetUser(isAdmin: false, role: RbacRoles.Estudiante);
        var resEst = await _controller.GetByRoute("/dashboard", CancellationToken.None);
        Assert.IsType<OkObjectResult>(resEst);

        SetUser(isAdmin: false, role: RbacRoles.Docente);
        var resDoc = await _controller.GetByRoute("/dashboard", CancellationToken.None);
        Assert.IsType<OkObjectResult>(resDoc);
    }

    [Fact]
    public async Task GetAllAdmin_NonAdmin_ReturnsForbid_AndAdminReturnsOk()
    {
        SetUser(isAdmin: false, role: RbacRoles.Docente);
        Assert.IsType<ForbidResult>(await _controller.GetAllAdmin(CancellationToken.None));

        SetUser(isAdmin: true);
        _serviceMock
            .Setup(s => s.GetAllVideosAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<HelpVideoDto>());

        var res = await _controller.GetAllAdmin(CancellationToken.None);
        Assert.IsType<OkObjectResult>(res);
    }

    [Theory]
    [InlineData("demo.mp4", "video/mp4")]
    [InlineData("demo.webm", "video/webm")]
    [InlineData("demo.ogg", "video/ogg")]
    [InlineData("demo.mov", "video/quicktime")]
    [InlineData("demo.bin", "application/octet-stream")]
    public void GetMedia_ExistingFile_ReturnsPhysicalFileWithExpectedMime(string fileName, string expectedMime)
    {
        var path = Path.Combine(_tempDir, fileName);
        File.WriteAllBytes(path, Encoding.UTF8.GetBytes("video-bytes"));
        _serviceMock.Setup(s => s.ResolveUploadedVideoPath(fileName)).Returns(path);

        var res = _controller.GetMedia(fileName);
        var fileRes = Assert.IsType<PhysicalFileResult>(res);
        Assert.Equal(expectedMime, fileRes.ContentType);
        Assert.True(fileRes.EnableRangeProcessing);
        Assert.Equal("public, max-age=86400", _controller.Response.Headers.CacheControl.ToString());
    }

    [Fact]
    public void GetMedia_MissingFile_ReturnsNotFound()
    {
        _serviceMock.Setup(s => s.ResolveUploadedVideoPath("missing.mp4")).Returns((string?)null);
        Assert.IsType<NotFoundObjectResult>(_controller.GetMedia("missing.mp4"));
    }

    [Fact]
    public async Task Create_NonAdmin_ReturnsForbid()
    {
        SetUser(isAdmin: false, role: RbacRoles.Docente);
        var res = await _controller.Create(new CreateHelpVideoFormRequest(), CancellationToken.None);
        Assert.IsType<ForbidResult>(res);
    }

    [Fact]
    public async Task Create_AdminWithFileAndRoles_ReturnsCreated_AndHandlesInvalidOperation()
    {
        SetUser(isAdmin: true);
        var bytes = Encoding.UTF8.GetBytes("mp4-content");
        await using var ms = new MemoryStream(bytes);
        var formFile = new FormFile(ms, 0, bytes.Length, "archivo", "guia.mp4")
        {
            Headers = new HeaderDictionary(),
            ContentType = "video/mp4"
        };

        _serviceMock
            .Setup(s => s.AddVideoAsync(It.IsAny<CreateHelpVideoRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new HelpVideoDto { Id = "v10", Title = "Guía" });

        var res = await _controller.Create(new CreateHelpVideoFormRequest
        {
            RouteKey = "/proyectos",
            Title = "Guía",
            Description = "Desc",
            Duration = "01:20",
            Roles = "docente, estudiante, docente",
            Archivo = formFile
        }, CancellationToken.None);

        var created = Assert.IsType<CreatedResult>(res);
        Assert.IsType<HelpVideoDto>(created.Value);

        _serviceMock
            .Setup(s => s.AddVideoAsync(It.IsAny<CreateHelpVideoRequest>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("URL inválida"));

        var bad = await _controller.Create(new CreateHelpVideoFormRequest
        {
            RouteKey = "/proyectos",
            Title = "Mal",
            Roles = ""
        }, CancellationToken.None);
        Assert.IsType<BadRequestObjectResult>(bad);
    }

    [Fact]
    public async Task Update_CoversForbidBadRequestNotFoundOkAndInvalidOp()
    {
        SetUser(isAdmin: false);
        Assert.IsType<ForbidResult>(await _controller.Update("1", "/r", new UpdateHelpVideoRequest(), CancellationToken.None));

        SetUser(isAdmin: true);
        Assert.IsType<BadRequestObjectResult>(await _controller.Update("1", "", new UpdateHelpVideoRequest(), CancellationToken.None));

        _serviceMock
            .Setup(s => s.UpdateVideoAsync("/r", "1", It.IsAny<UpdateHelpVideoRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((HelpVideoDto?)null);
        Assert.IsType<NotFoundObjectResult>(await _controller.Update("1", "/r", new UpdateHelpVideoRequest(), CancellationToken.None));

        _serviceMock
            .Setup(s => s.UpdateVideoAsync("/r", "2", It.IsAny<UpdateHelpVideoRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new HelpVideoDto { Id = "2", Title = "Actualizado" });
        Assert.IsType<OkObjectResult>(await _controller.Update("2", "/r", new UpdateHelpVideoRequest(), CancellationToken.None));

        _serviceMock
            .Setup(s => s.UpdateVideoAsync("/r", "3", It.IsAny<UpdateHelpVideoRequest>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("Duplicado"));
        Assert.IsType<BadRequestObjectResult>(await _controller.Update("3", "/r", new UpdateHelpVideoRequest(), CancellationToken.None));
    }

    [Fact]
    public async Task Reorder_And_Delete_CoverAllBranches()
    {
        SetUser(isAdmin: false);
        Assert.IsType<ForbidResult>(await _controller.Reorder(new ReorderHelpVideosRequest { RouteKey = "/r" }, CancellationToken.None));
        Assert.IsType<ForbidResult>(await _controller.Delete("1", "/r", CancellationToken.None));

        SetUser(isAdmin: true);
        Assert.IsType<BadRequestObjectResult>(await _controller.Reorder(new ReorderHelpVideosRequest { RouteKey = "" }, CancellationToken.None));

        _serviceMock
            .Setup(s => s.ReorderVideosAsync("/r", It.IsAny<IReadOnlyList<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<HelpVideoDto>());
        Assert.IsType<OkObjectResult>(await _controller.Reorder(new ReorderHelpVideosRequest { RouteKey = "/r", OrderedIds = new List<string>() }, CancellationToken.None));

        Assert.IsType<BadRequestObjectResult>(await _controller.Delete("1", "", CancellationToken.None));

        _serviceMock.Setup(s => s.DeleteVideoAsync("/r", "missing", It.IsAny<CancellationToken>())).ReturnsAsync(false);
        Assert.IsType<NotFoundObjectResult>(await _controller.Delete("missing", "/r", CancellationToken.None));

        _serviceMock.Setup(s => s.DeleteVideoAsync("/r", "ok", It.IsAny<CancellationToken>())).ReturnsAsync(true);
        Assert.IsType<NoContentResult>(await _controller.Delete("ok", "/r", CancellationToken.None));
    }
}
