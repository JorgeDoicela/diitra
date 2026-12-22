using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using diitra_application.Common.Academic;
using diitra_application.Security;
using diitra_application.Security.DTOs;
using diitra_domain.Identity.Entities;
using diitra_domain.Identity.Enums;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Security;
using Microsoft.EntityFrameworkCore;
using Moq;
using Xunit;

namespace diitra_tests.Security;

[Trait("Category", "Unit")]
public sealed class AdminServiceTests
{
    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    private static AdminService CreateService(
        DiitraContext ctx,
        Mock<IAuditService>? auditMock = null,
        Mock<IRbacService>? rbacMock = null,
        Mock<IAcademicPeriodService>? periodMock = null,
        Mock<ISigafiDirectoryService>? dirMock = null)
    {
        auditMock ??= new Mock<IAuditService>();
        rbacMock ??= new Mock<IRbacService>();
        periodMock ??= new Mock<IAcademicPeriodService>();
        periodMock.Setup(p => p.GetActivePeriodIdAsync(It.IsAny<CancellationToken>())).ReturnsAsync("2026-I");

        var sigafiMock = new Mock<ISigafiAcademicService>();
        dirMock ??= new Mock<ISigafiDirectoryService>();

        return new AdminService(ctx, auditMock.Object, rbacMock.Object, periodMock.Object, sigafiMock.Object, dirMock.Object);
    }

    [Fact]
    public async Task GetUsersAsync_StudentsAndExternals_FilterAndPageCorrectly()
    {
        await using var ctx = CreateContext(nameof(GetUsersAsync_StudentsAndExternals_FilterAndPageCorrectly));

        ctx.Carreras.Add(new Carrera { IdCarrera = 1, Carrera1 = "Desarrollo de Software", AliasCarrera = "TDS", EsInstituto = 1 });
        ctx.Cursos.Add(new Curso { IdNivel = 10, IdCarrera = 1, Nivel = "Cuarto" });
        ctx.Alumnos.AddRange(
            new Alumno { IdAlumno = "1700000010", PrimerNombre = "Ana", ApellidoPaterno = "Perez", IdNivel = 10, EmailInstitucional = "ana@istpet.edu.ec" },
            new Alumno { IdAlumno = "1700000011", PrimerNombre = "Luis", ApellidoPaterno = "Gomez", IdNivel = 10, Email = "luis@istpet.edu.ec" });
        ctx.Matriculas.Add(new Matricula { IdMatricula = 1, IdAlumno = "1700000010", IdPeriodo = "2026-I", IdNivel = 10, Valida = 1, Retirado = false });
        ctx.Users.Add(new User { IdUsuario = 50, IdSigafi = "ext@ejemplo.org", Nombre = "Evaluador Externo", TablaSigafi = "otros", Activo = true, EmailInstitucional = "ext@ejemplo.org" });
        await ctx.SaveChangesAsync();

        var svc = CreateService(ctx);

        var activos = await svc.GetUsersAsync("ana", type: "ESTUDIANTE", page: 1, pageSize: 10, carrera: "Software", estadoEstudiante: "ACTIVO", nivel: "Cuarto");
        Assert.Equal(1, activos.TotalCount);
        Assert.Single(activos.Items);
        Assert.False(activos.Items[0].EsGraduado);

        var graduados = await svc.GetUsersAsync("luis", type: "ESTUDIANTE", estadoEstudiante: "GRADUADO");
        Assert.Equal(1, graduados.TotalCount);
        Assert.True(graduados.Items[0].EsGraduado);

        var todos = await svc.GetUsersAsync("", type: "ESTUDIANTE", estadoEstudiante: "TODOS");
        Assert.Equal(2, todos.TotalCount);

        var externos = await svc.GetUsersAsync("evaluador", type: "EXTERNO");
        Assert.Equal(1, externos.TotalCount);
        Assert.Equal("Evaluador Externo", externos.Items[0].NombreCompleto);
    }

    [Fact]
    public async Task Metadata_RegisterExternal_Roles_Departments_And_AuditLogs_Work()
    {
        await using var ctx = CreateContext(nameof(Metadata_RegisterExternal_Roles_Departments_And_AuditLogs_Work));
        var adminUser = new User { IdUsuario = 1, IdSigafi = "1700000001", Nombre = "Admin Ejemplo", TablaSigafi = "profesor", Activo = true };
        var extUser = new User { IdUsuario = 2, IdSigafi = "par@externo.org", Nombre = "Par Anterior", TablaSigafi = "otros", Activo = true, EmailInstitucional = "par@externo.org" };
        var studUser = new User { IdUsuario = 3, IdSigafi = "1700000003", Nombre = "Est Ejemplo", TablaSigafi = "alumno", Activo = true };

        var extUuid = Guid.NewGuid();
        var studUuid = Guid.NewGuid();
        ctx.Users.AddRange(adminUser, extUser, studUser);
        ctx.InvUsuariosMetadata.AddRange(
            new InvUsuarioMetadata { IdUsuario = 2, Uuid = extUuid, OrcidId = "0000-0001", Version = 1 },
            new InvUsuarioMetadata { IdUsuario = 3, Uuid = studUuid, Version = 1 });
        ctx.Set<InvAuditAdmin>().Add(new InvAuditAdmin
        {
            IdUsuarioAdmin = 1,
            IdUsuarioAfectado = 2,
            Accion = "REGISTRO_EXTERNO",
            Modulo = "USUARIOS",
            Detalle = "Alta de par externo",
            Fecha = DateTime.UtcNow
        });
        await ctx.SaveChangesAsync();

        var dirMock = new Mock<ISigafiDirectoryService>();
        dirMock.Setup(d => d.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.Administrativos, null, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<SigafiDirectoryPersonDto> { new() { Departamento = "Investigación" } });

        var svc = CreateService(ctx, dirMock: dirMock);

        var depts = await svc.GetDepartmentsAsync();
        Assert.Contains("Sin departamento asignado", depts);
        Assert.Contains("Investigación", depts);

        var meta = await svc.GetUserMetadataAsync(extUuid.ToString());
        Assert.NotNull(meta);
        Assert.Equal("0000-0001", meta!.OrcidId);

        Assert.True(await svc.UpdateUserMetadataAsync(extUuid.ToString(), new UserMetadataDto
        {
            Nombre = "Par Actualizado",
            Email = "nuevo.par@externo.org",
            OrcidId = "0000-0002",
            Especialidad = "IA"
        }));

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            svc.UpdateUserMetadataAsync(studUuid.ToString(), new UserMetadataDto { OrcidId = "0000-0003" }));

        Assert.True(await svc.RegisterExternalUserAsync(new ExternalUserDto
        {
            Cedula = "1700000088",
            Nombres = "Carlos",
            Apellidos = "Externo",
            Email = "carlos@externo.org",
            Institucion = "Universidad Ejemplo",
            GradoAcademico = "PhD"
        }));

        // Duplicado debe fallar
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            svc.RegisterExternalUserAsync(new ExternalUserDto { Cedula = "1700000088", Email = "otro@externo.org" }));

        // Assign & Revoke role
        Assert.True(await svc.AssignRoleAsync("1700000001", RbacRoles.Docente, "DOCENTE"));
        Assert.True(await svc.RevokeRoleAsync("1700000001", RbacRoles.Docente, "DOCENTE"));

        // Audit logs
        var recent = await svc.GetRecentAuditLogsAsync();
        Assert.Single(recent);

        var paged = await svc.GetAuditLogsPagedAsync(
            DateTime.UtcNow.AddDays(-1),
            DateTime.UtcNow.AddDays(1),
            "REGISTRO_EXTERNO",
            "USUARIOS",
            "par",
            page: 1,
            pageSize: 10);
        Assert.Equal(1, paged.TotalCount);
    }
}
