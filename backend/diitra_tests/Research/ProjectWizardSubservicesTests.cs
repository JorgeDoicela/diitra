using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Diitra.Application.Research;
using Diitra.Application.Research.Dtos;
using diitra_domain.Identity.Entities;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Research.Subservices;
using Microsoft.EntityFrameworkCore;
using Moq;
using Xunit;

namespace diitra_tests.Research;

[Trait("Category", "Unit")]
[Trait("Feature", "ProjectWizard")]
public class ProjectWizardSubservicesTests
{
    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    private static Mock<IProjectWizardCoreSubservice> CreateCoreMock(DiitraContext ctx)
    {
        var mock = new Mock<IProjectWizardCoreSubservice>();
        mock.Setup(m => m.SaveChangesWithConcurrencyResolutionAsync())
            .Returns(() => ctx.SaveChangesAsync());
        return mock;
    }

    [Fact]
    public async Task SyncObjetivosAsync_ParseaHtmlYTextoPlanoYActualizaGeneral()
    {
        await using var ctx = CreateContext(nameof(SyncObjetivosAsync_ParseaHtmlYTextoPlanoYActualizaGeneral));
        var sut = new ProjectWizardComponentsSubservice(ctx, CreateCoreMock(ctx).Object);

        var ids1 = await sut.SyncObjetivosAsync(
            projectId: 10,
            objetivoGeneral: "<p>Diseñar un sistema &amp; validar prototipo</p>",
            objetivos: new List<string>
            {
                "<ul><li>1. Levantar requerimientos</li><li>2. Desarrollar módulo</li></ul>",
                "3) Validar resultados",
                "   "
            });

        Assert.Equal(4, ids1.Count);
        var general = await ctx.InvObjetivosProyecto.SingleAsync(o => o.IdProyecto == 10 && o.EsGeneral);
        Assert.Equal("Diseñar un sistema & validar prototipo", general.Descripcion);
        var especificos = await ctx.InvObjetivosProyecto
            .Where(o => o.IdProyecto == 10 && !o.EsGeneral)
            .OrderBy(o => o.Orden)
            .ToListAsync();
        Assert.Equal(3, especificos.Count);
        Assert.Equal("Levantar requerimientos", especificos[0].Descripcion);
        Assert.Equal("Desarrollar módulo", especificos[1].Descripcion);
        Assert.Equal("Validar resultados", especificos[2].Descripcion);

        // Actualización de general y fallback HTML sin cierre de etiqueta
        var ids2 = await sut.SyncObjetivosAsync(
            projectId: 10,
            objetivoGeneral: null,
            objetivos: new List<string> { "<p>1. Objetivo sin cierre" });

        Assert.Equal(2, ids2.Count);
        var generalUpdated = await ctx.InvObjetivosProyecto.SingleAsync(o => o.IdProyecto == 10 && o.EsGeneral);
        Assert.Equal("Objetivo General por definir", generalUpdated.Descripcion);
    }

    [Fact]
    public async Task SyncPresupuestoAsync_ActualizaExistenteProtegeGastosYEliminaSinGastos()
    {
        await using var ctx = CreateContext($"{nameof(SyncPresupuestoAsync_ActualizaExistenteProtegeGastosYEliminaSinGastos)}_{Guid.NewGuid():N}");
        var itemConGasto = new InvPresupuestoItem
        {
            IdItem = 50101,
            IdProyecto = 20,
            Categoria = "Equipos",
            Detalle = "Sensor IoT",
            Cantidad = 2,
            ValorUnitario = 100,
            ValorTotal = 200,
            InvGastos = new List<InvGasto>
            {
                new() { IdGasto = 50101, Uuid = Guid.NewGuid(), IdProyecto = 20, IdItem = 50101, Monto = 180, Descripcion = "Compra 1" }
            }
        };
        var itemHuerfanoSinGasto = new InvPresupuestoItem
        {
            IdItem = 50102,
            IdProyecto = 20,
            Categoria = "Otros",
            Detalle = "Item Borrable",
            Cantidad = 1,
            ValorUnitario = 50,
            ValorTotal = 50
        };
        var itemHuerfanoConGasto = new InvPresupuestoItem
        {
            IdItem = 50103,
            IdProyecto = 20,
            Categoria = "Otros",
            Detalle = "Item Protegido",
            Cantidad = 1,
            ValorUnitario = 70,
            ValorTotal = 70,
            InvGastos = new List<InvGasto>
            {
                new() { IdGasto = 50102, Uuid = Guid.NewGuid(), IdProyecto = 20, IdItem = 50103, Monto = 40, Descripcion = "Compra 2" }
            }
        };
        ctx.InvPresupuestoItems.AddRange(itemConGasto, itemHuerfanoSinGasto, itemHuerfanoConGasto);
        await ctx.SaveChangesAsync();

        var sut = new ProjectWizardComponentsSubservice(ctx, CreateCoreMock(ctx).Object);
        await sut.SyncPresupuestoAsync(20, new List<RecursoNecesarioDto>
        {
            new() { Descripcion = "sensor iot", Cantidad = "1", CostoUnitario = 50, EsGastoCapital = true, IdPartida = "530804" },
            new() { Descripcion = "Licencia Software", Cantidad = "invalid", CostoUnitario = 120, EsGastoCapital = false },
            new() { Descripcion = "   ", Cantidad = "1", CostoUnitario = 10 }
        });
        await ctx.SaveChangesAsync();

        var items = await ctx.InvPresupuestoItems.Where(i => i.IdProyecto == 20).ToListAsync();
        Assert.Equal(3, items.Count); // Sensor IoT + Item Protegido + Licencia Software
        Assert.DoesNotContain(items, i => i.Detalle == "Item Borrable");

        var updated = items.Single(i => i.IdItem == 50101);
        Assert.Equal(180, updated.ValorTotal); // Math.Max(50, 180 ejecutado)
        Assert.True(updated.EsGastoCapital);
        Assert.Equal("530804", updated.IdPartida);

        var created = items.Single(i => i.Detalle == "Licencia Software");
        Assert.Equal(1, created.Cantidad);
        Assert.Equal(120, created.ValorTotal);
    }

    [Fact]
    public async Task SyncMmlImpactosBibliografiaYRecursosDisponibles_SerializaYLimpia()
    {
        await using var ctx = CreateContext(nameof(SyncMmlImpactosBibliografiaYRecursosDisponibles_SerializaYLimpia));
        ctx.InvProyectos.Add(new InvProyecto { IdProyecto = 30, Uuid = "proj-30", Titulo = "Proyecto 30" });
        await ctx.SaveChangesAsync();

        var sut = new ProjectWizardComponentsSubservice(ctx, CreateCoreMock(ctx).Object);

        await sut.SyncMmlAsync(30, new List<MmlRowDto>
        {
            new() { Nivel = "Fin", Resumen = "  Contribuir a la innovación  ", Indicadores = "KPI 1" },
            new() { Nivel = "Vacio", Resumen = "   " }
        });
        await sut.SyncImpactosAsync(30, new ImpactoProyectoDto { Social = "Mejora comunitaria" });
        await sut.SyncBibliografiaAsync(30, new List<string> { "  Ref A  ", "Ref A", "", "Ref B" });
        await sut.SyncRecursosDisponiblesAsync(30, new List<RecursoDisponibleDto>
        {
            new() { Descripcion = "  Laboratorio  ", Cantidad = "1", Fuente = "ISTPET" },
            new() { Descripcion = "" }
        });
        await ctx.SaveChangesAsync();

        var p = await ctx.InvProyectos.FindAsync(30);
        Assert.NotNull(p!.MmlJson);
        Assert.Contains("Contribuir a la innovaci", p.MmlJson);
        Assert.NotNull(p.ImpactosJson);
        Assert.Contains("Mejora comunitaria", p.ImpactosJson);
        Assert.NotNull(p.BibliografiaJson);
        Assert.Contains("Ref B", p.BibliografiaJson);
        Assert.NotNull(p.RecursosDisponiblesJson);
        Assert.Contains("Laboratorio", p.RecursosDisponiblesJson);

        // Limpiar con vacíos
        await sut.SyncMmlAsync(30, new List<MmlRowDto>());
        await sut.SyncImpactosAsync(30, new ImpactoProyectoDto());
        await sut.SyncBibliografiaAsync(30, new List<string>());
        await sut.SyncRecursosDisponiblesAsync(30, new List<RecursoDisponibleDto>());
        await ctx.SaveChangesAsync();

        Assert.Null(p.MmlJson);
        Assert.Null(p.ImpactosJson);
        Assert.Null(p.BibliografiaJson);
        Assert.Null(p.RecursosDisponiblesJson);
    }

    [Fact]
    public async Task SyncProductosYCronogramaAsync_SincronizaConCatalogoYPreservaProgreso()
    {
        await using var ctx = CreateContext(nameof(SyncProductosYCronogramaAsync_SincronizaConCatalogoYPreservaProgreso));
        ctx.InvCatTipoProductos.Add(new InvCatTipoProducto
        {
            IdTipoProducto = 7,
            Uuid = Guid.NewGuid().ToString(),
            Categoria = "Publicaciones",
            Nombre = "Artículo Científico"
        });
        ctx.InvProductos.AddRange(
            new InvProducto { IdProducto = 10, Uuid = Guid.NewGuid().ToString(), IdProyecto = 40, IdTipoProducto = 7, Titulo = "Artículo Científico", Cantidad = 1 },
            new InvProducto { IdProducto = 11, Uuid = Guid.NewGuid().ToString(), IdProyecto = 40, IdTipoProducto = 1, Titulo = "Producto Obsoleto", Cantidad = 1 }
        );
        ctx.InvCronogramas.AddRange(
            new InvCronograma { IdActividad = 10, IdProyecto = 40, IdObjetivo = 100, NumeroActividad = 1, Descripcion = "Actividad Uno", Progreso = 0 },
            new InvCronograma { IdActividad = 11, IdProyecto = 40, IdObjetivo = 100, NumeroActividad = 2, Descripcion = "Actividad Con Avance", Progreso = 50 },
            new InvCronograma { IdActividad = 12, IdProyecto = 40, IdObjetivo = 100, NumeroActividad = 3, Descripcion = "Actividad Sin Avance", Progreso = 0 }
        );
        await ctx.SaveChangesAsync();

        var sut = new ProjectWizardComponentsSubservice(ctx, CreateCoreMock(ctx).Object);

        await sut.SyncProductosAsync(40, new List<ProductoEsperadoDto>
        {
            new() { Tipo = "Artículo Científico", Cantidad = "1" },
            new() { Tipo = "Prototipo Funcional", Cantidad = "2" }
        });

        await sut.SyncCronogramaAsync(40, new List<int> { 100, 200 }, new List<ActividadCronogramaDto>
        {
            new() { Numero = 1, IdObjetivo = 1, Actividad = "Actividad Uno", Responsable = "Docente Ejemplo", EsEntregableCaces = true, FechaInicioPrevista = "2026-03-01", FechaFinPrevista = "2026-04-01" },
            new() { Numero = 4, IdObjetivo = 99, Actividad = "Actividad Nueva", Responsable = "Estudiante Ejemplo" }
        });
        await ctx.SaveChangesAsync();

        var productos = await ctx.InvProductos.Where(p => p.IdProyecto == 40).ToListAsync();
        Assert.Equal(2, productos.Count);
        Assert.Contains(productos, p => p.Titulo == "Prototipo Funcional" && p.Cantidad == 2);
        Assert.DoesNotContain(productos, p => p.Titulo == "Producto Obsoleto");

        var acts = await ctx.InvCronogramas.Where(c => c.IdProyecto == 40).ToListAsync();
        Assert.Equal(3, acts.Count); // Uno (actualizada), Con Avance (protegida), Nueva (creada); Sin Avance eliminada
        Assert.DoesNotContain(acts, a => a.Descripcion == "Actividad Sin Avance");
        Assert.Equal(200, acts.Single(a => a.IdActividad == 10).IdObjetivo);
        Assert.Equal(100, acts.Single(a => a.Descripcion == "Actividad Nueva").IdObjetivo);
    }

    [Fact]
    public async Task Classification_SyncResearchGroupAndAssociativeAsync_ValidaGrupoYModalidades()
    {
        await using var ctx = CreateContext(nameof(Classification_SyncResearchGroupAndAssociativeAsync_ValidaGrupoYModalidades));
        var groupUuid = Guid.NewGuid().ToString();
        ctx.InvGruposInvestigacion.Add(new InvGrupoInvestigacion
        {
            IdGrupo = 5,
            Uuid = groupUuid,
            Nombre = "Grupo IA Aplicada",
            Estado = "Aprobado",
            Activo = true
        });
        await ctx.SaveChangesAsync();

        var teamMock = new Mock<IProjectTeamService>();
        teamMock.Setup(t => t.BuildProjectInvestigadoresFromGroupAsync(5, 1, It.IsAny<List<InvestigadorDto>?>()))
            .ReturnsAsync(new List<InvestigadorDto>
            {
                new() { Cedula = "1700000001", Nombre = "Docente Ejemplo", Rol = "Director de Proyecto", Activo = true }
            });

        var validatorMock = new Mock<IProjectTeamValidator>();
        validatorMock.Setup(v => v.ValidateTeamAsync(1, It.IsAny<string>(), It.IsAny<List<InvestigadorDto>>()))
            .ReturnsAsync((SyncResult?)null);

        var sut = new ProjectWizardClassificationSubservice(ctx, teamMock.Object, validatorMock.Object);
        var project = new InvProyecto { IdProyecto = 1, Uuid = "proj-1", Titulo = "Proyecto Demo" };

        // 1. Asociativo sin grupo
        var errMissing = await sut.SyncResearchGroupAndAssociativeAsync(project, new ProyectoDto { TieneGrupoInvestigacion = true });
        Assert.NotNull(errMissing);
        Assert.False(errMissing!.Success);

        // 2. Asociativo con grupo inexistente
        var errNotFound = await sut.SyncResearchGroupAndAssociativeAsync(project, new ProyectoDto { GrupoInvestigacionTipo = "SI", GrupoInvestigacionUuid = "no-existe" });
        Assert.NotNull(errNotFound);
        Assert.False(errNotFound!.Success);

        // 3. Asociativo válido
        var dtoOk = new ProyectoDto { TieneGrupoInvestigacion = true, GrupoInvestigacionUuid = groupUuid };
        var resGroup = await sut.SyncResearchGroupAndAssociativeAsync(project, dtoOk);
        Assert.Null(resGroup);
        Assert.True(project.TieneGrupo);
        Assert.Equal(5, project.IdGrupo);
        Assert.Equal("GRUPO", project.ModalidadEquipo);

        // 4. No asociativo con 2 investigadores => EQUIPO
        var dtoEquipo = new ProyectoDto
        {
            TieneGrupoInvestigacion = false,
            GrupoInvestigacionTipo = "NO",
            ModalidadEquipo = "GRUPO",
            Investigadores = new List<InvestigadorDto>
            {
                new() { Cedula = "1700000001", Activo = true },
                new() { Cedula = "1700000002", Activo = true }
            }
        };
        var resEquipo = await sut.SyncResearchGroupAndAssociativeAsync(project, dtoEquipo);
        Assert.Null(resEquipo);
        Assert.Equal("EQUIPO", project.ModalidadEquipo);
        Assert.Null(project.IdGrupo);

        // 5. Validador rechaza equipo
        validatorMock.Setup(v => v.ValidateTeamAsync(1, "INDIVIDUAL", It.IsAny<List<InvestigadorDto>>()))
            .ReturnsAsync(new SyncResult { Success = false, Message = "Error de cupo" });
        var dtoFailVal = new ProyectoDto
        {
            TieneGrupoInvestigacion = false,
            Investigadores = new List<InvestigadorDto> { new() { Cedula = "1700000001", Activo = true } }
        };
        var resFail = await sut.SyncResearchGroupAndAssociativeAsync(project, dtoFailVal);
        Assert.NotNull(resFail);
        Assert.False(resFail!.Success);
    }

    [Fact]
    public async Task Classification_SyncConvocatoriaProgramDomainYCreator_CubreTodasLasRamas()
    {
        await using var ctx = CreateContext(nameof(Classification_SyncConvocatoriaProgramDomainYCreator_CubreTodasLasRamas));
        ctx.InvConvocatorias.AddRange(
            new InvConvocatoria { IdConvocatoria = 1, Uuid = "c1", CodigoConvocatoria = "C1", Titulo = "Cerrada", Anio = "2024", IdPeriodo = "2024-I", FechaCierre = DateOnly.FromDateTime(DateTime.Today.AddDays(-5)) },
            new InvConvocatoria { IdConvocatoria = 2, Uuid = "c2", CodigoConvocatoria = "C2", Titulo = "Abierta", Anio = "2026", IdPeriodo = "2026-I", FechaCierre = DateOnly.FromDateTime(DateTime.Today.AddDays(30)) }
        );
        ctx.InvProgramas.Add(new InvPrograma { IdPrograma = 3, Uuid = Guid.NewGuid().ToString(), Nombre = "Programa Ciencia", Activo = true });
        ctx.InvTiposInvestigacion.AddRange(
            new InvTipoInvestigacion { IdTipo = 4, Uuid = Guid.NewGuid().ToString(), Nombre = "Investigación Básica", Activo = true },
            new InvTipoInvestigacion { IdTipo = 5, Uuid = Guid.NewGuid().ToString(), Nombre = "Desarrollo Experimental", Activo = true }
        );
        ctx.InvSublineas.Add(new InvSublinea { IdSublinea = 6, Uuid = Guid.NewGuid().ToString(), Nombre = "Sublinea IA", Activo = true });
        ctx.InvDominios.Add(new InvDominio { IdDominio = 7, Uuid = Guid.NewGuid().ToString(), Nombre = "Tecnologías de la Información", Activo = true });
        ctx.Users.AddRange(
            new User { IdUsuario = 50, IdSigafi = "1700000050", TablaSigafi = "profesor", Nombre = "Docente Creador" },
            new User { IdUsuario = 51, IdSigafi = "1700000051", TablaSigafi = "alumno", Nombre = "Estudiante Creador" }
        );
        await ctx.SaveChangesAsync();

        var teamMock = new Mock<IProjectTeamService>();
        var sut = new ProjectWizardClassificationSubservice(ctx, teamMock.Object);
        var project = new InvProyecto { IdProyecto = 99, Uuid = "proj-99", Titulo = "Proyecto Clasificación" };

        // Convocatoria cerrada
        var closedRes = await sut.SyncConvocatoriaAndObjectivesPndAsync(project, new ProyectoDto { IdConvocatoria = 1 });
        Assert.NotNull(closedRes);
        Assert.False(closedRes!.Success);

        // Convocatoria abierta + PND
        var openRes = await sut.SyncConvocatoriaAndObjectivesPndAsync(project, new ProyectoDto { IdConvocatoria = 2, IdObjetivoPnd = 8 });
        Assert.Null(openRes);
        Assert.Equal(2, project.IdConvocatoria);
        Assert.Equal(8, project.IdObjetivoPnd);

        // Programa, tipo (básica y experimental), sublínea, TRL
        await sut.SyncProgramAndTypesAsync(project, new ProyectoDto
        {
            Programa = "Programa Ciencia",
            TipoInvestigacion = "BASICA APLICADA",
            SublineaInvestigacion = "Sublinea IA",
            IdEntidadAliada = 12,
            TrlInicial = 2,
            TrlActual = 3,
            TrlMeta = 5
        });
        Assert.Equal(3, project.IdPrograma);
        Assert.Equal(4, project.IdTipo);
        Assert.Equal(6, project.IdSublinea);
        Assert.Equal(12, project.IdEntidadAliada);

        await sut.SyncProgramAndTypesAsync(project, new ProyectoDto { TipoInvestigacion = "EXPERIMENTAL PURA" });
        Assert.Equal(5, project.IdTipo);
        Assert.Null(project.IdPrograma);
        Assert.Null(project.IdSublinea);

        // Dominio y carreras
        await sut.SyncAcademicDomainAndCareersAsync(project, new ProyectoDto { Dominio = "Tecnologías de la Información", IdCarrera = 1 });
        await ctx.SaveChangesAsync();
        Assert.Single(ctx.InvProyectosDominios.Where(d => d.IdProyecto == 99));

        // Creador docente (se vincula como Director)
        await sut.SyncGroupMembersAndCreatorAsync(project, new ProyectoDto(), "1700000050", isOversightUser: false);
        await ctx.SaveChangesAsync();
        var directorLink = await ctx.InvProyectoParticipantes.SingleAsync(pp => pp.IdProyecto == 99 && pp.IdUsuario == 50);
        Assert.True(directorLink.EsDirector);
        Assert.Equal("Director de Proyecto", directorLink.Rol);

        // Creador alumno (se vincula como Semillerista)
        await sut.SyncGroupMembersAndCreatorAsync(project, new ProyectoDto(), "1700000051", isOversightUser: false);
        await ctx.SaveChangesAsync();
        var studentLink = await ctx.InvProyectoParticipantes.SingleAsync(pp => pp.IdProyecto == 99 && pp.IdUsuario == 51);
        Assert.False(studentLink.EsDirector);
        Assert.Equal("Semillerista", studentLink.Rol);
    }
}
