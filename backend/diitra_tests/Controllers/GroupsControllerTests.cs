using System;
using System.Collections.Generic;
using System.Security.Claims;
using System.Threading.Tasks;
using diitra_api.Controllers;
using diitra_application.Research;
using diitra_application.Research.Dtos;
using Diitra.Application.Common.Documents;
using Diitra.Domain.Common.Documents;
using diitra_domain.Identity.Enums;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Controllers;

[Trait("Category", "Unit")]
public sealed class GroupsControllerTests
{
    private readonly Mock<IGroupsService> _groupsMock = new();
    private readonly Mock<IGroupDocumentOrchestrator> _docOrchMock = new();
    private readonly GroupsController _controller;

    public GroupsControllerTests()
    {
        _controller = new GroupsController(_groupsMock.Object, _docOrchMock.Object, NullLogger<GroupsController>.Instance);
        SetUser(userRef: "1700000001", role: RbacRoles.Docente);
    }

    private void SetUser(string? userRef = null, string? role = null, bool isAdmin = false, string? tablaSigafi = null)
    {
        var claims = new List<Claim> { new(ClaimTypes.Name, "Usuario Ejemplo") };
        if (!string.IsNullOrEmpty(userRef))
            claims.Add(new Claim(ClaimTypes.NameIdentifier, userRef));
        if (!string.IsNullOrEmpty(role))
            claims.Add(new Claim(ClaimTypes.Role, role));
        if (isAdmin)
            claims.Add(new Claim("es_admin", "true"));
        if (!string.IsNullOrEmpty(tablaSigafi))
            claims.Add(new Claim("tabla_sigafi", tablaSigafi));

        _controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(claims, "Test"))
            }
        };
    }

    [Fact]
    public async Task GetAll_And_PublicEndpoints_ReturnExpectedResults()
    {
        _groupsMock.Setup(s => s.GetAllAsync("ia", "1700000001", false, null))
            .ReturnsAsync(new List<GroupDto>());
        Assert.IsType<OkObjectResult>(await _controller.GetAll("ia", null));

        _groupsMock.Setup(s => s.GetPublicGroupsAsync("ia")).ReturnsAsync(new List<GroupDto>());
        Assert.IsType<OkObjectResult>(await _controller.GetPublicGroups("ia"));

        _groupsMock.Setup(s => s.GetPublicGroupByUuidAsync("missing")).ReturnsAsync((GroupDto?)null);
        Assert.IsType<NotFoundResult>(await _controller.GetPublicGroupByUuid("missing"));

        _groupsMock.Setup(s => s.GetPublicGroupByUuidAsync("g1")).ReturnsAsync(new GroupDto { Uuid = "g1" });
        Assert.IsType<OkObjectResult>(await _controller.GetPublicGroupByUuid("g1"));
    }

    [Fact]
    public async Task GetByUuid_EnforcesVisibilityRules()
    {
        _groupsMock.Setup(s => s.GetByUuidAsync("none")).ReturnsAsync((GroupDto?)null);
        Assert.IsType<NotFoundResult>(await _controller.GetByUuid("none"));

        var pendingOther = new GroupDto { Uuid = "g-other", Estado = "Pendiente", Activo = true, IdProfesorCoordinador = "1700000099" };
        _groupsMock.Setup(s => s.GetByUuidAsync("g-other")).ReturnsAsync(pendingOther);
        var forbid = Assert.IsType<ObjectResult>(await _controller.GetByUuid("g-other"));
        Assert.Equal(403, forbid.StatusCode);

        var approved = new GroupDto { Uuid = "g-app", Estado = "Aprobado", Activo = true, IdProfesorCoordinador = "1700000099" };
        _groupsMock.Setup(s => s.GetByUuidAsync("g-app")).ReturnsAsync(approved);
        Assert.IsType<OkObjectResult>(await _controller.GetByUuid("g-app"));

        var ownMember = new GroupDto
        {
            Uuid = "g-mem",
            Estado = "Pendiente",
            Activo = true,
            IdProfesorCoordinador = "1700000099",
            Miembros = new List<GroupMemberDto> { new() { Cedula = "1700000001", Activo = true } }
        };
        _groupsMock.Setup(s => s.GetByUuidAsync("g-mem")).ReturnsAsync(ownMember);
        Assert.IsType<OkObjectResult>(await _controller.GetByUuid("g-mem"));
    }

    [Fact]
    public async Task Create_BlocksStudent_AllowsDocente_AndHandlesErrors()
    {
        SetUser(userRef: "1700000002", role: RbacRoles.Estudiante, tablaSigafi: "alumno");
        var resEst = Assert.IsType<ObjectResult>(await _controller.Create(new CreateGroupDto()));
        Assert.Equal(403, resEst.StatusCode);

        SetUser(userRef: "1700000001", role: RbacRoles.Docente);
        _groupsMock.Setup(s => s.CreateAsync(It.IsAny<CreateGroupDto>(), "Usuario Ejemplo"))
            .ReturnsAsync(new GroupDto { Uuid = "g-new" });

        var created = Assert.IsType<CreatedAtActionResult>(await _controller.Create(new CreateGroupDto { Nombre = "G1" }));
        Assert.Equal("g-new", created.RouteValues?["uuid"]);

        _groupsMock.Setup(s => s.CreateAsync(It.IsAny<CreateGroupDto>(), It.IsAny<string?>()))
            .ThrowsAsync(new InvalidOperationException("Siglas duplicadas"));
        Assert.IsType<BadRequestObjectResult>(await _controller.Create(new CreateGroupDto()));

        _groupsMock.Setup(s => s.CreateAsync(It.IsAny<CreateGroupDto>(), It.IsAny<string?>()))
            .ThrowsAsync(new Exception("DB error"));
        var err500 = Assert.IsType<ObjectResult>(await _controller.Create(new CreateGroupDto()));
        Assert.Equal(500, err500.StatusCode);
    }

    [Fact]
    public async Task Update_Deactivate_Reactivate_Members_And_Reviews_CoverBranches()
    {
        var editable = new GroupDto { Uuid = "g1", Estado = "Pendiente", IdProfesorCoordinador = "1700000001" };
        _groupsMock.Setup(s => s.GetByUuidAsync("g1")).ReturnsAsync(editable);
        _groupsMock.Setup(s => s.UpdateAsync("g1", It.IsAny<CreateGroupDto>(), It.IsAny<string?>()))
            .ReturnsAsync(editable);

        Assert.IsType<OkObjectResult>(await _controller.Update("g1", new CreateGroupDto { Nombre = "Editado" }));

        var locked = new GroupDto { Uuid = "g-lock", Estado = "Aprobado", IdProfesorCoordinador = "1700000001" };
        _groupsMock.Setup(s => s.GetByUuidAsync("g-lock")).ReturnsAsync(locked);
        var forbidUpd = Assert.IsType<ObjectResult>(await _controller.Update("g-lock", new CreateGroupDto()));
        Assert.Equal(403, forbidUpd.StatusCode);

        // Docente Deactivate -> soft delete
        _groupsMock.Setup(s => s.DeleteAsync("g1", "1700000001")).ReturnsAsync(true);
        Assert.IsType<OkObjectResult>(await _controller.Deactivate("g1"));

        // Admin Deactivate -> DeactivateAsync
        SetUser(userRef: "1700000000", isAdmin: true);
        _groupsMock.Setup(s => s.DeactivateAsync("g1")).ReturnsAsync(true);
        Assert.IsType<NoContentResult>(await _controller.Deactivate("g1"));

        // Reactivate
        _groupsMock.Setup(s => s.ReactivateAsync("g1")).ReturnsAsync(true);
        Assert.IsType<OkObjectResult>(await _controller.Reactivate("g1"));
        _groupsMock.Setup(s => s.ReactivateAsync("none")).ReturnsAsync(false);
        Assert.IsType<NotFoundObjectResult>(await _controller.Reactivate("none"));

        // AddMember & RemoveMember
        _groupsMock.Setup(s => s.AddMemberAsync("g1", It.IsAny<GroupMemberDto>())).ReturnsAsync(true);
        Assert.IsType<OkResult>(await _controller.AddMember("g1", new GroupMemberDto()));

        _groupsMock.Setup(s => s.GetGroupUuidByMemberIdAsync(5)).ReturnsAsync("g1");
        _groupsMock.Setup(s => s.RemoveMemberAsync(5, "motivo")).ReturnsAsync(true);
        Assert.IsType<NoContentResult>(await _controller.RemoveMember(5, "motivo"));

        // Review / StartReview / CancelReview
        _groupsMock.Setup(s => s.ReviewGroupAsync("g1", true, "RES-01")).ReturnsAsync(true);
        Assert.IsType<OkObjectResult>(await _controller.ReviewGroup("g1", new ReviewGroupRequest { Aprobado = true, ResolucionAprobacion = "RES-01" }));

        _groupsMock.Setup(s => s.StartReviewAsync("g1")).ReturnsAsync(true);
        Assert.IsType<OkObjectResult>(await _controller.StartReview("g1"));

        _groupsMock.Setup(s => s.CancelReviewAsync("g1")).ReturnsAsync(true);
        Assert.IsType<OkObjectResult>(await _controller.CancelReview("g1"));
    }

    [Fact]
    public async Task ProposalDocumentPdf_And_Data_CoverSuccessAndFailure()
    {
        SetUser(userRef: "1700000000", isAdmin: true);
        _groupsMock.Setup(s => s.GetByUuidAsync("g1")).ReturnsAsync(new GroupDto { Uuid = "g1", Estado = "Aprobado", Activo = true });

        _docOrchMock.Setup(o => o.GenerateProposalDocumentAsync("g1", "Usuario Ejemplo", false, default))
            .ReturnsAsync(new DocumentResult { PdfBytes = new byte[] { 1, 2, 3 }, FileName = "g1.pdf" });
        var pdfRes = Assert.IsType<FileContentResult>(await _controller.GetProposalDocumentPdf("g1", false));
        Assert.Equal("application/pdf", pdfRes.ContentType);

        _docOrchMock.Setup(o => o.BuildGroupDocumentDataAsync("g1", default))
            .ReturnsAsync(new { Nombre = "Grupo IA" });
        Assert.IsType<OkObjectResult>(await _controller.GetProposalDocumentData("g1"));

        _docOrchMock.Setup(o => o.BuildGroupDocumentDataAsync("g1", default))
            .ThrowsAsync(new KeyNotFoundException("No existe"));
        Assert.IsType<NotFoundObjectResult>(await _controller.GetProposalDocumentData("g1"));
    }
}
