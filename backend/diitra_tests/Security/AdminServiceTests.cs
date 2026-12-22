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

    [Fact]
    public async Task GetUsersAsync_AdministrativosAndDocentes_FilterHoursCareersAndDepartments()
    {
        await using var ctx = CreateContext(nameof(GetUsersAsync_AdministrativosAndDocentes_FilterHoursCareersAndDepartments));

        var sistema = new SystemEntity { IdSistema = 1, Codigo = RbacRoles.SystemCode, Detalle = "DIITRA" };
        var modulo = new IdentityModule { IdModulos = 1, Nombre = "Proyectos", EsActivo = true, Sistema = sistema };
        var modOp = new ModuleOperation { IdModulosOperaciones = 1, EsActivo = true, Module = modulo };
        var roleDoc = new Role
        {
            IdRol = 1,
            CodigoRol = RbacRoles.Docente,
            Nombre = "Docente Investigador",
            EsActivo = true,
            RoleModuleOperations = new List<RoleModuleOperation> { new() { IdRol = 1, EsActivo = true, ModuleOperation = modOp } }
        };
        var userDoc = new User { IdUsuario = 10, IdSigafi = "1700000100", Nombre = "Docente Ejemplo", Activo = true, TablaSigafi = "profesor" };
        var userAdm = new User { IdUsuario = 11, IdSigafi = "1700000101", Nombre = "Admin Ejemplo", Activo = true, TablaSigafi = "profesor" };
        var carrera = new Carrera { IdCarrera = 5, Carrera1 = "Desarrollo de Software", AliasCarrera = "TDS", EsInstituto = 1 };

        ctx.Roles.Add(roleDoc);
        ctx.Users.AddRange(userDoc, userAdm);
        ctx.UserRoles.AddRange(
            new UserRole { IdUsuarioRol = 1, IdUsuario = 10, IdRol = 1, User = userDoc, Role = roleDoc, EsActivo = true },
            new UserRole { IdUsuarioRol = 2, IdUsuario = 11, IdRol = 1, User = userAdm, Role = roleDoc, EsActivo = true });
        ctx.InvUsuariosMetadata.Add(new InvUsuarioMetadata { IdUsuario = 10, Uuid = Guid.NewGuid(), OrcidId = "0000-0009", AceptoTerminosFirma = true, Version = 1 });
        ctx.Carreras.Add(carrera);
        ctx.ProfesoresCarrerasPeriodos.Add(new ProfesoresCarrerasPeriodo
        {
            IdProfesor = "1700000100",
            IdCarrera = 5,
            IdPeriodo = "2026-I",
            EsActivo = 1,
            IdCarreraNavigation = carrera
        });
        ctx.InvConfigWorkflows.Add(new InvConfigWorkflow { IdWorkflow = 1, Activo = true, ContabilizaCargaHoraria = true, EstadoDestino = "En Ejecución", EstadoOrigen = "Aprobado" });
        var proj = new InvProyecto { IdProyecto = 1, Uuid = "p-1", Titulo = "Proj", Estado = "En Ejecución" };
        ctx.InvProyectos.Add(proj);
        ctx.InvProyectoParticipantes.Add(new InvProyectoParticipante
        {
            IdProyecto = 1,
            IdUsuario = 10,
            TipoParticipante = "Docente",
            HorasSemanales = 6,
            Activo = true,
            IdProyectoNavigation = proj
        });
        await ctx.SaveChangesAsync();

        var dirMock = new Mock<ISigafiDirectoryService>();
        dirMock.Setup(d => d.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.Administrativos, "2026-I", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<SigafiDirectoryPersonDto>
            {
                new() { IdUsuario = 11, IdProfesor = "1700000101", NombreCompleto = "Admin Ejemplo", Email = "adm@istpet.edu.ec", Departamento = "Investigación", CargoInstituto = "Coordinador" },
                new() { IdProfesor = "1700000102", NombreCompleto = "Sin Depto", Email = "sd@istpet.edu.ec", Departamento = null }
            });
        dirMock.Setup(d => d.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.Docentes, "2026-I", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<SigafiDirectoryPersonDto>
            {
                new() { IdUsuario = 10, IdProfesor = "1700000100", NombreCompleto = "Docente Ejemplo", Email = "doc@istpet.edu.ec", HorasInvestigacion = 10, Departamento = "TI", CargoInstituto = "Docente" }
            });
        dirMock.Setup(d => d.GetInstitutionalDirectoryAsync(SigafiDirectoryScope.DocentesConHorasInvestigacion, "2026-I", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<SigafiDirectoryPersonDto>
            {
                new() { IdUsuario = 10, IdProfesor = "1700000100", NombreCompleto = "Docente Ejemplo", Email = "doc@istpet.edu.ec", HorasInvestigacion = 10 }
            });

        var svc = CreateService(ctx, dirMock: dirMock);

        var adminsDept = await svc.GetUsersAsync("coord", type: "ADMINISTRATIVO", page: 0, pageSize: 0, departamento: "Investigación");
        Assert.Equal(1, adminsDept.TotalCount);
        Assert.Equal("Investigación", adminsDept.Items[0].Departamento);

        var adminsNoDept = await svc.GetUsersAsync("", type: "ADMINISTRATIVO", departamento: "Sin departamento asignado");
        Assert.Equal(1, adminsNoDept.TotalCount);

        var docentes = await svc.GetUsersAsync("docente", type: "DOCENTE", carrera: "Software", soloConHoras: false);
        Assert.Equal(1, docentes.TotalCount);
        Assert.Equal(6, docentes.Items[0].HorasAsignadas);
        Assert.Contains("Desarrollo de Software", docentes.Items[0].Carrera);

        var docentesHoras = await svc.GetUsersAsync("", type: "DOCENTE", soloConHoras: true);
        Assert.Equal(1, docentesHoras.TotalCount);

        var roles = await svc.GetAvailableRolesAsync();
        Assert.Single(roles);
        Assert.Equal(RbacRoles.Docente, roles[0].CodigoRol);
    }

    [Fact]
    public async Task AssignRevokeAndExternalValidations_CoverProvisioningAndEdgeCases()
    {
        await using var ctx = CreateContext($"{nameof(AssignRevokeAndExternalValidations_CoverProvisioningAndEdgeCases)}_{Guid.NewGuid():N}");

        ctx.Profesores.Add(new Profesore { IdProfesor = "1700000200", PrimerNombre = "Pedro", PrimerApellido = "Doc", EmailInstitucional = "pedro@istpet.edu.ec" });
        ctx.Alumnos.Add(new Alumno { IdAlumno = "1700000201", PrimerNombre = "Maria", ApellidoPaterno = "Est", EmailInstitucional = "maria@istpet.edu.ec" });
        ctx.Roles.Add(new Role { IdRol = 50099, CodigoRol = "inactivo_rol", Nombre = "Inactivo", EsActivo = false });
        var existingExt = new User { IdUsuario = 50030, IdSigafi = "otro@ext.org", Nombre = "Otro Ext", TablaSigafi = "otros", Activo = true, EmailInstitucional = "otro@ext.org" };
        var dupEmailUser = new User { IdUsuario = 50031, IdSigafi = "dup@ext.org", Nombre = "Dup", TablaSigafi = "otros", Activo = true, EmailInstitucional = "dup@ext.org" };
        var extUuid = Guid.NewGuid();
        ctx.Users.AddRange(existingExt, dupEmailUser);
        ctx.InvUsuariosMetadata.Add(new InvUsuarioMetadata { IdUsuario = 50030, Uuid = extUuid, Version = 1 });
        await ctx.SaveChangesAsync();

        var svc = CreateService(ctx);

        // Metadata inexistente
        Assert.Null(await svc.GetUserMetadataAsync(Guid.NewGuid().ToString()));
        Assert.False(await svc.UpdateUserMetadataAsync(Guid.NewGuid().ToString(), new UserMetadataDto()));

        // Email duplicado al actualizar metadata externo
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            svc.UpdateUserMetadataAsync(extUuid.ToString(), new UserMetadataDto { Email = "dup@ext.org" }));

        // Rol inactivo retorna false
        Assert.False(await svc.AssignRoleAsync("1700000200", "inactivo_rol", "DOCENTE"));

        // Usuario inexistente en tablas base retorna false
        Assert.False(await svc.AssignRoleAsync("9999999999", RbacRoles.Docente, "DOCENTE"));
        Assert.False(await svc.AssignRoleAsync("9999999998", RbacRoles.Estudiante, "ESTUDIANTE"));

        // Auto-provisión de profesor y estudiante + re-asignación (deduplicación)
        Assert.True(await svc.AssignRoleAsync("1700000200", RbacRoles.Docente, "DOCENTE"));
        Assert.True(await svc.AssignRoleAsync("1700000200", RbacRoles.Docente, "DOCENTE"));
        Assert.True(await svc.AssignRoleAsync("1700000201", RbacRoles.Estudiante, "ESTUDIANTE"));

        // Revoke rol inexistente retorna false
        Assert.False(await svc.RevokeRoleAsync("1700000200", "rol_inexistente"));

        // RegisterExternalUser validaciones contra profesor y alumno
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            svc.RegisterExternalUserAsync(new ExternalUserDto { Cedula = "1700000200", Email = "nuevo1@ext.org" }));
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            svc.RegisterExternalUserAsync(new ExternalUserDto { Cedula = "1700000201", Email = "nuevo2@ext.org" }));

        // RegisterExternalUser con FullName y DefaultRole personalizado
        Assert.True(await svc.RegisterExternalUserAsync(new ExternalUserDto
        {
            Cedula = "1700000299",
            FullName = "Dra. Evaluadora Completa",
            Email = "evaluadora@ext.org",
            DefaultRole = RbacRoles.RevisorExterno
        }));
    }
}
