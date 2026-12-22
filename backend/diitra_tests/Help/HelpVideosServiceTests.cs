using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Xunit;
using diitra_application.Help.DTOs;
using diitra_domain.Common.MultiSystem;
using diitra_infrastructure.Help;
using diitra_infrastructure.data.models;

namespace diitra_tests.Help;

[Trait("Category", "Unit")]
public sealed class HelpVideosServiceTests : IDisposable
{
    private static readonly string[] DocenteRoles = { "docente" };
    private static readonly string[] RevisorRoles = { "revisor" };
    private static readonly string[] AdminRoles = { "diitra_admin" };
    private readonly string _tempUploadsRoot;
    private readonly DiitraContext _context;
    private readonly HelpVideosService _service;

    public HelpVideosServiceTests()
    {
        _tempUploadsRoot = Path.Combine(Path.GetTempPath(), $"diitra_help_videos_test_{Guid.NewGuid():N}");
        Directory.CreateDirectory(_tempUploadsRoot);

        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase($"DiitraHelpVideosDb_{Guid.NewGuid():N}")
            .Options;

        _context = new DiitraContext(options);

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Support:UploadsRootPath"] = _tempUploadsRoot
            })
            .Build();

        _service = new HelpVideosService(_context, config);
    }

    [Fact]
    public async Task AddAndGetVideosByRoute_ShouldPersistInInvConfigsGenerales_AndFilterByRole()
    {
        await _service.AddVideoAsync(new CreateHelpVideoRequest
        {
            RouteKey = "/dashboard",
            Title = "Video General DIITRA",
            Url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            Duration = "02:30",
            Roles = new List<string>()
        });

        await _service.AddVideoAsync(new CreateHelpVideoRequest
        {
            RouteKey = "/dashboard",
            Title = "Solo Revisores",
            Url = "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/view",
            Roles = new List<string> { "revisor" }
        });

        var forDocente = await _service.GetVideosByRouteAsync("/dashboard", DocenteRoles);
        Assert.Single(forDocente);
        Assert.Equal("Video General DIITRA", forDocente[0].Title);

        var forRevisor = await _service.GetVideosByRouteAsync("/dashboard", RevisorRoles);
        Assert.Equal(2, forRevisor.Count);

        var forAdmin = await _service.GetVideosByRouteAsync("/dashboard", AdminRoles);
        Assert.Equal(2, forAdmin.Count);

        var configRow = await _context.InvConfigsGenerales
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Clave == "Help.Videos./dashboard");
        Assert.NotNull(configRow);
        Assert.Equal(SistemaIds.Diitra, configRow!.IdSistema);
    }

    [Fact]
    public async Task UploadAndDeleteVideo_ShouldSaveAndRemovePhysicalFileAndConfigRow()
    {
        var bytes = Encoding.UTF8.GetBytes("fake-mp4-binary-payload");
        await using var ms = new MemoryStream(bytes);

        var created = await _service.AddVideoAsync(new CreateHelpVideoRequest
        {
            RouteKey = "/investigacion/workspace",
            Title = "Guía del Workspace Colaborativo",
            Archivo = new HelpVideoUploadedFile
            {
                FileName = "tutorial.mp4",
                ContentType = "video/mp4",
                Length = bytes.Length,
                Stream = ms
            }
        });

        Assert.True(created.IsUploadedFile);
        Assert.False(string.IsNullOrWhiteSpace(created.FileName));
        Assert.StartsWith("/api/help/videos/media/", created.Url);

        var physicalPath = _service.ResolveUploadedVideoPath(created.FileName!);
        Assert.NotNull(physicalPath);
        Assert.True(File.Exists(physicalPath!));

        var deleted = await _service.DeleteVideoAsync("/investigacion/workspace", created.Id);
        Assert.True(deleted);
        Assert.False(File.Exists(physicalPath!));

        var remaining = await _service.GetAllVideosAsync();
        Assert.Empty(remaining);
    }

    [Fact]
    public async Task AddVideo_WithUnsupportedExtension_ShouldThrowInvalidOperationException()
    {
        var bytes = Encoding.UTF8.GetBytes("not-a-video");
        await using var ms = new MemoryStream(bytes);

        await Assert.ThrowsAsync<InvalidOperationException>(async () =>
            await _service.AddVideoAsync(new CreateHelpVideoRequest
            {
                RouteKey = "/dashboard",
                Title = "Archivo inválido",
                Archivo = new HelpVideoUploadedFile
                {
                    FileName = "malware.exe",
                    ContentType = "application/octet-stream",
                    Length = bytes.Length,
                    Stream = ms
                }
            }));
    }

    [Fact]
    public async Task UpdateAndReorderVideos_ShouldPersistChangesAndOrder()
    {
        var first = await _service.AddVideoAsync(new CreateHelpVideoRequest
        {
            RouteKey = "/convocatorias",
            Title = "Paso 1",
            Url = "https://vimeo.com/123456789"
        });
        var second = await _service.AddVideoAsync(new CreateHelpVideoRequest
        {
            RouteKey = "/convocatorias",
            Title = "Paso 2",
            Url = "https://vimeo.com/987654321"
        });

        var updated = await _service.UpdateVideoAsync("/convocatorias", first.Id, new UpdateHelpVideoRequest
        {
            Title = "Paso 1 Actualizado",
            Duration = "01:45",
            Url = "https://vimeo.com/123456789",
            Roles = new List<string> { "docente" }
        });

        Assert.NotNull(updated);
        Assert.Equal("Paso 1 Actualizado", updated!.Title);
        Assert.Equal("01:45", updated.Duration);
        Assert.Single(updated.Roles);

        var reordered = await _service.ReorderVideosAsync("/convocatorias", new[] { second.Id, first.Id });
        Assert.Equal(2, reordered.Count);
        Assert.Equal(second.Id, reordered[0].Id);
        Assert.Equal(1, reordered[0].Order);
        Assert.Equal(first.Id, reordered[1].Id);
        Assert.Equal(2, reordered[1].Order);
    }

    public void Dispose()
    {
        _context.Dispose();
        if (Directory.Exists(_tempUploadsRoot))
        {
            Directory.Delete(_tempUploadsRoot, recursive: true);
        }
    }
}
