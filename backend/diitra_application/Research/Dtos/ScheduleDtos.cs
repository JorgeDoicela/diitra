using System;
using System.Collections.Generic;

namespace Diitra.Application.Research.Dtos
{
    public class CronogramaResumenDto
    {
        public string TituloProyecto { get; set; } = string.Empty;
        public string? CodigoInstitucional { get; set; }
        public string Modalidad { get; set; } = "INVESTIGACION";
        public string? FechaInicioProyecto { get; set; }
        public string? FechaFinProyecto { get; set; }
        public string RolAcceso { get; set; } = "LECTURA"; // ADMIN | DIRECTOR | CO_INVESTIGADOR | ESTUDIANTE | REVISOR | LECTURA
        public int TotalActividades { get; set; }
        public int ActividadesCompletadas { get; set; }
        public int ActividadesEnCurso { get; set; }
        public int ActividadesAtrasadas { get; set; }
        public decimal PorcentajeAvanceGlobal { get; set; }
        public string SemaforoPlazos { get; set; } = "VERDE"; // VERDE, AMARILLO, ROJO
        public int HitosCacesTotales { get; set; }
        public int HitosCacesCumplidos { get; set; }
        public bool PuedeEditar { get; set; }
        public string EstadoProyecto { get; set; } = string.Empty;

        public List<ActividadCronogramaItemDto> Actividades { get; set; } = new();
        public List<ObjetivoCronogramaDto> ObjetivosEspecificos { get; set; } = new();
        public List<ParticipantePresupuestoDto> ParticipantesEquipo { get; set; } = new();
    }

    public class ObjetivoCronogramaDto
    {
        public int IdObjetivo { get; set; }
        public int Orden { get; set; }
        public string Descripcion { get; set; } = string.Empty;
    }

    public class ActividadCronogramaItemDto
    {
        public int IdActividad { get; set; }
        public string Uuid { get; set; } = string.Empty;
        public int IdProyecto { get; set; }
        public int IdObjetivo { get; set; }
        public string? ObjetivoDescripcion { get; set; }
        public int NumeroActividad { get; set; }
        public string Descripcion { get; set; } = string.Empty;
        public string? RecursosNecesarios { get; set; }
        public string? Responsable { get; set; }
        public string? Entregable { get; set; }
        public string? FechaInicioPrevista { get; set; }
        public string? FechaFinPrevista { get; set; }
        public decimal Progreso { get; set; }
        public decimal Ponderacion { get; set; }
        public bool EsEntregableCaces { get; set; }
        public string ColorHex { get; set; } = "#0070f3";
        public string Estado { get; set; } = "PENDIENTE"; // PENDIENTE, EN_CURSO, COMPLETADA, ATRASADA
        public List<bool> Semanas { get; set; } = new();
    }

    public class ActualizarProgresoActividadRequest
    {
        public decimal Progreso { get; set; }
        public string? Entregable { get; set; }
        public string? Observaciones { get; set; }
    }

    public class GuardarActividadRequest
    {
        public int? IdActividad { get; set; }
        public int? IdObjetivo { get; set; }
        public int NumeroActividad { get; set; }
        public string Descripcion { get; set; } = string.Empty;
        public string? RecursosNecesarios { get; set; }
        public string? Responsable { get; set; }
        public string? Entregable { get; set; }
        public string? FechaInicioPrevista { get; set; }
        public string? FechaFinPrevista { get; set; }
        public decimal? Progreso { get; set; }
        public decimal? Ponderacion { get; set; }
        public bool EsEntregableCaces { get; set; }
        public string? ColorHex { get; set; }
    }

    public class CronogramaGlobalResumenDto
    {
        public int TotalProyectos { get; set; }
        public int ProyectosAlDia { get; set; }
        public int ProyectosConRetraso { get; set; }
        public int ProyectosCriticos { get; set; }
        public int TotalActividades { get; set; }
        public int ActividadesCompletadas { get; set; }
        public int ActividadesAtrasadas { get; set; }
        public decimal PorcentajeAvanceGlobal { get; set; }
        public int HitosCacesTotales { get; set; }
        public int HitosCacesCumplidos { get; set; }
        public string SemaforoGlobal { get; set; } = "VERDE";
        public List<CronogramaGlobalProyectoDto> Proyectos { get; set; } = new();
    }

    public class CronogramaGlobalProyectoDto
    {
        public string Uuid { get; set; } = string.Empty;
        public string CodigoInstitucional { get; set; } = string.Empty;
        public string Titulo { get; set; } = string.Empty;
        public string Modalidad { get; set; } = "INVESTIGACION";
        public string Estado { get; set; } = string.Empty;
        public string? Carrera { get; set; }
        public string? Periodo { get; set; }
        public string? DirectorNombre { get; set; }
        public string? FechaInicio { get; set; }
        public string? FechaFin { get; set; }
        public int TotalActividades { get; set; }
        public int Completadas { get; set; }
        public int EnCurso { get; set; }
        public int Atrasadas { get; set; }
        public decimal PorcentajeAvance { get; set; }
        public int HitosCacesTotales { get; set; }
        public int HitosCacesCumplidos { get; set; }
        public string SemaforoPlazos { get; set; } = "VERDE";
    }
}
