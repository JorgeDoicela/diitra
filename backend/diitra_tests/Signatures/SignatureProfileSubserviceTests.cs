using diitra_application.Signatures;
using diitra_domain.Identity.Entities;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Signatures.Subservices;
using Diitra.Infrastructure.Common.Storage;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Signatures;

public class SignatureProfileSubserviceTests
{
    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    private static SignatureProfileSubservice CreateService(
        DiitraContext context,
        Mock<IFileStorageService>? storageMock = null)
    {
        storageMock ??= new Mock<IFileStorageService>();
        return new SignatureProfileSubservice(
            context,
            storageMock.Object,
            NullLogger<SignatureProfileSubservice>.Instance);
    }

    [Fact]
    public async Task GetProfileAsync_UsuarioInexistente_RetornaNull()
    {
        await using var ctx = CreateContext(nameof(GetProfileAsync_UsuarioInexistente_RetornaNull));
        var svc = CreateService(ctx);

        var result = await svc.GetProfileAsync(9999);

        Assert.Null(result);
    }

    [Fact]
    public async Task GetProfileAsync_ProfesorSinPerfil_ResuelveCargoDepartamentoEIniciales()
    {
        await using var ctx = CreateContext(nameof(GetProfileAsync_ProfesorSinPerfil_ResuelveCargoDepartamentoEIniciales));
        ctx.Users.Add(new User
        {
            IdUsuario = 10,
            Nombre = "Ana Maria Perez",
            TablaSigafi = "profesor",
            IdSigafi = "1700000001",
            Activo = true
        });
        ctx.Departamentos.Add(new Departamento
        {
            Iddepartamentos = 1,
            NombreDepartamento = "Investigación e Innovación"
        });
        ctx.CargosInstituto.Add(new CargoInstituto
        {
            IdCargoInstituto = 2,
            Nombre = "Docente Investigador"
        });
        ctx.Contratos.Add(new Contrato
        {
            IdContrato = 100,
            IdProfesor = "1700000001",
            Iddepartamentos = 1,
            IdCargoInstituto = 2,
            EsActivo = 1
        });
        await ctx.SaveChangesAsync();

        var svc = CreateService(ctx);
        var result = await svc.GetProfileAsync(10);

        Assert.NotNull(result);
        Assert.False(result!.EsConfigurado);
        Assert.Equal("Docente Investigador", result.Cargo);
        Assert.Equal("Investigación e Innovación", result.Departamento);
        Assert.Equal("AM", result.Iniciales);
    }

    [Fact]
    public async Task GetProfileAsync_AlumnoSinPerfil_ResuelveEstudianteYCarrera()
    {
        await using var ctx = CreateContext(nameof(GetProfileAsync_AlumnoSinPerfil_ResuelveEstudianteYCarrera));
        ctx.Users.Add(new User
        {
            IdUsuario = 20,
            Nombre = "Carlos Gomez",
            TablaSigafi = "alumno",
            IdSigafi = "1700000002",
            Activo = true
        });
        ctx.Carreras.Add(new Carrera
        {
            IdCarrera = 5,
            Carrera1 = "Desarrollo de Software"
        });
        ctx.AlumnosCarreras.Add(new AlumnosCarrera
        {
            IdAlumno = "1700000002",
            IdCarrera = 5
        });
        await ctx.SaveChangesAsync();

        var svc = CreateService(ctx);
        var result = await svc.GetProfileAsync(20);

        Assert.NotNull(result);
        Assert.Equal("Estudiante", result!.Cargo);
        Assert.Equal("Desarrollo de Software", result.Departamento);
        Assert.Equal("CG", result.Iniciales);
    }

    [Fact]
    public async Task UpsertProfileAsync_NuevoYActualizacionConFirmaValida_PersisteYRegistraAuditoria()
    {
        await using var ctx = CreateContext(nameof(UpsertProfileAsync_NuevoYActualizacionConFirmaValida_PersisteYRegistraAuditoria));
        var svc = CreateService(ctx);
        var validPngBase64 = Convert.ToBase64String(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 });

        var created = await svc.UpsertProfileAsync(30, new UpdateSignatureProfileDto
        {
            FirmaImagenB64 = $"data:image/png;base64,{validPngBase64}",
            Iniciales = "jp",
            Cargo = "  Coordinador  ",
            Departamento = "  DIITRA  "
        });

        Assert.True(created.EsConfigurado);
        Assert.Equal("JP", created.Iniciales);
        Assert.Equal("Coordinador", created.Cargo);
        Assert.Equal("DIITRA", created.Departamento);
        Assert.Equal($"data:image/png;base64,{validPngBase64}", created.FirmaImagenB64);

        var fetched = await svc.GetProfileAsync(30);
        Assert.NotNull(fetched);
        Assert.True(fetched!.EsConfigurado);
        Assert.Equal("Coordinador", fetched.Cargo);

        var updated = await svc.UpsertProfileAsync(30, new UpdateSignatureProfileDto
        {
            FirmaImagenB64 = validPngBase64,
            Iniciales = "jd",
            Cargo = "Director",
            Departamento = "Investigación"
        });

        Assert.True(updated.EsConfigurado);
        Assert.Equal("Director", updated.Cargo);
        Assert.Equal(2, await ctx.InvLopdpAuditoriaDatos.CountAsync());
    }

    [Fact]
    public async Task UpsertProfileAsync_Base64InvalidoOExcedeTamanio_LanzaArgumentException()
    {
        await using var ctx = CreateContext(nameof(UpsertProfileAsync_Base64InvalidoOExcedeTamanio_LanzaArgumentException));
        var svc = CreateService(ctx);

        await Assert.ThrowsAsync<ArgumentException>(() => svc.UpsertProfileAsync(40, new UpdateSignatureProfileDto
        {
            FirmaImagenB64 = "!!!no-es-base64-valido!!!"
        }));

        await Assert.ThrowsAsync<ArgumentException>(() => svc.UpsertProfileAsync(40, new UpdateSignatureProfileDto
        {
            FirmaImagenB64 = new string('A', 307_205)
        }));
    }

    [Fact]
    public async Task PerfilConRutaLegacy_LeeYEliminaDesdeStorageYManejaErrores()
    {
        await using var ctx = CreateContext(nameof(PerfilConRutaLegacy_LeeYEliminaDesdeStorageYManejaErrores));
        var storageMock = new Mock<IFileStorageService>();
        storageMock.Setup(s => s.GetFileAsync("signatures/u50.png"))
            .ReturnsAsync(new byte[] { 1, 2, 3, 4 });
        storageMock.Setup(s => s.DeleteFileAsync("signatures/u50.png"))
            .ThrowsAsync(new IOException("Archivo bloqueado"));

        ctx.DocUserSignaturePerfiles.Add(new DocUserSignaturePerfil
        {
            Uuid = Guid.NewGuid().ToString(),
            IdUsuario = 50,
            FirmaImagenB64 = "signatures/u50.png",
            Iniciales = "LG",
            Cargo = "Docente",
            Departamento = "TI",
            EsConfigurado = true,
            CreadoEn = DateTime.UtcNow,
            ActualizadoEn = DateTime.UtcNow
        });
        await ctx.SaveChangesAsync();

        var svc = CreateService(ctx, storageMock);
        var profile = await svc.GetProfileAsync(50);

        Assert.NotNull(profile);
        Assert.StartsWith("data:image/png;base64,", profile!.FirmaImagenB64);

        var validB64 = Convert.ToBase64String(new byte[] { 9, 8, 7 });
        var updated = await svc.UpsertProfileAsync(50, new UpdateSignatureProfileDto
        {
            FirmaImagenB64 = validB64,
            Iniciales = "LG",
            Cargo = "Docente",
            Departamento = "TI"
        });

        Assert.Equal($"data:image/png;base64,{validB64}", updated.FirmaImagenB64);
        storageMock.Verify(s => s.DeleteFileAsync("signatures/u50.png"), Times.Once);

        // Storage falla al leer ruta legacy -> retorna null en FirmaImagenB64 sin lanzar excepción
        var failStorage = new Mock<IFileStorageService>();
        failStorage.Setup(s => s.GetFileAsync("signatures/missing.png"))
            .ThrowsAsync(new FileNotFoundException());
        ctx.DocUserSignaturePerfiles.Add(new DocUserSignaturePerfil
        {
            Uuid = Guid.NewGuid().ToString(),
            IdUsuario = 51,
            FirmaImagenB64 = "signatures/missing.png",
            Cargo = "Docente",
            Departamento = "TI",
            EsConfigurado = true
        });
        await ctx.SaveChangesAsync();

        var svcFail = CreateService(ctx, failStorage);
        var failedProfile = await svcFail.GetProfileAsync(51);
        Assert.NotNull(failedProfile);
        Assert.Null(failedProfile!.FirmaImagenB64);

        // Perfil parcial (solo Cargo, sin Departamento) cae a resolución SIGAFI del usuario
        ctx.Users.Add(new User
        {
            IdUsuario = 52,
            Nombre = "Luis Torres",
            TablaSigafi = "alumno",
            IdSigafi = "1700000052",
            Activo = true
        });
        ctx.Carreras.Add(new Carrera { IdCarrera = 52, Carrera1 = "Gastronomía" });
        ctx.AlumnosCarreras.Add(new AlumnosCarrera { IdAlumno = "1700000052", IdCarrera = 52 });
        ctx.DocUserSignaturePerfiles.Add(new DocUserSignaturePerfil
        {
            Uuid = Guid.NewGuid().ToString(),
            IdUsuario = 52,
            Cargo = "Becario",
            EsConfigurado = false
        });
        await ctx.SaveChangesAsync();

        var partialProfile = await svc.GetProfileAsync(52);
        Assert.NotNull(partialProfile);
        Assert.Equal("Becario", partialProfile!.Cargo);
        Assert.Equal("Gastronomía", partialProfile.Departamento);
        Assert.Equal("LT", partialProfile.Iniciales);

        var perfilDirect = await ctx.DocUserSignaturePerfiles.FirstAsync(p => p.IdUsuario == 52);
        perfilDirect.TipoSello = "compacto";
        Assert.Equal("compacto", perfilDirect.TipoSello);
    }
}
