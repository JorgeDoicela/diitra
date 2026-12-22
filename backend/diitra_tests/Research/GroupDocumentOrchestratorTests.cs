using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Diitra.Application.Common.Documents;
using Diitra.Domain.Common.Documents;
using diitra_domain.Identity.Entities;
using diitra_infrastructure.data.models;
using diitra_infrastructure.Research;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Research;

[Trait("Category", "Unit")]
public sealed class GroupDocumentOrchestratorTests
{
    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    [Fact]
    public async Task BuildGroupDocumentDataAsync_And_GenerateProposalDocumentAsync_ResolveMembersAndCareers()
    {
        await using var ctx = CreateContext(nameof(BuildGroupDocumentDataAsync_And_GenerateProposalDocumentAsync_ResolveMembersAndCareers));

        var coord = new User { IdUsuario = 1, IdSigafi = "1700000001", Nombre = "Coord Ejemplo", EmailInstitucional = "coord@istpet.edu.ec", TablaSigafi = "profesor", Activo = true };
        var est1 = new User { IdUsuario = 2, IdSigafi = "1700000002", Nombre = "Est Matricula", TablaSigafi = "alumno", Activo = true };
        var est2 = new User { IdUsuario = 3, IdSigafi = "1700000003", Nombre = "Est Directo", TablaSigafi = "alumno", Activo = true };
        var dominio = new InvDominio { IdDominio = 1, Uuid = "dom-1", Nombre = "Tecnologías" };
        var linea = new InvLineaInvestigacion { IdLinea = 1, Uuid = "lin-1", CodigoLinea = "LIN-01", NombreLinea = "IA Aplicada" };
        var carrera = new Carrera { IdCarrera = 10, Carrera1 = "Desarrollo de Software", AliasCarrera = "TDS" };

        ctx.Users.AddRange(coord, est1, est2);
        ctx.InvDominios.Add(dominio);
        ctx.InvLineasInvestigacion.Add(linea);
        ctx.Carreras.Add(carrera);
        ctx.Cursos.Add(new Curso { IdNivel = 5, IdCarrera = 10 });
        ctx.Matriculas.Add(new Matricula { IdMatricula = 1, IdAlumno = "1700000002", IdPeriodo = "2026-I", IdNivel = 5, Valida = 1 });
        ctx.Alumnos.Add(new Alumno { IdAlumno = "1700000003", IdNivel = 5 });

        var group = new InvGrupoInvestigacion
        {
            IdGrupo = 1,
            Uuid = "grp-uuid-1",
            Nombre = "Grupo de IA",
            Siglas = "GIA",
            TipoGrupo = "Investigación",
            IdCoordinador = 1,
            IdDominio = 1,
            Mision = "Investigar",
            Vision = "Liderar",
            ObjetivoGeneral = "Desarrollar soluciones",
            FechaCreacion = new DateOnly(2026, 1, 15)
        };
        group.IdLineas.Add(linea);
        group.IdCarreras.Add(carrera);
        group.InvGruposMiembros.Add(new InvGrupoMiembro { IdGrupo = 1, IdUsuario = 1, Rol = "Coordinador", Activo = true });
        group.InvGruposMiembros.Add(new InvGrupoMiembro { IdGrupo = 1, IdUsuario = 2, Rol = "Estudiante Semillerista", Activo = true });
        group.InvGruposMiembros.Add(new InvGrupoMiembro { IdGrupo = 1, IdUsuario = 3, Rol = "", Activo = true });

        ctx.InvGruposInvestigacion.Add(group);
        await ctx.SaveChangesAsync();

        var engineMock = new Mock<IDocumentEngine>();
        engineMock.Setup(e => e.GenerateAsync(It.IsAny<DocumentRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new DocumentResult { PdfBytes = new byte[] { 1, 2, 3 }, FileName = "grupo.pdf" });

        var sut = new GroupDocumentOrchestrator(ctx, engineMock.Object, NullLogger<GroupDocumentOrchestrator>.Instance);

        var dataObj = await sut.BuildGroupDocumentDataAsync("grp-uuid-1");
        var dict = Assert.IsType<Dictionary<string, object>>(dataObj);
        Assert.Equal("Grupo de IA", dict["nombre_grupo"]);
        Assert.Equal("IA Aplicada", dict["lineas_investigacion"]);
        Assert.Equal("Desarrollo de Software", dict["carreras_vinculadas"]);

        var pdf = await sut.GenerateProposalDocumentAsync("grp-uuid-1", "admin", isDraft: true);
        Assert.Equal("grupo.pdf", pdf.FileName);

        await Assert.ThrowsAsync<KeyNotFoundException>(() => sut.BuildGroupDocumentDataAsync("no-existe"));
    }
}
