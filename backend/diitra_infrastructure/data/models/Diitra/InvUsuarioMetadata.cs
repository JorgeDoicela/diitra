using System;
using diitra_domain.Identity.Entities;

namespace diitra_infrastructure.data.models;


/// <summary>
/// [SISTEMA] Perfil extendido del investigador y configuraciones de firma/seguridad
/// </summary>
public partial class InvUsuarioMetadata
{
    public int IdMetadata { get; set; }
    public Guid Uuid { get; set; } = Guid.NewGuid();
    public int IdUsuario { get; set; }
    
    // Perfil Investigador (Normativa CACES/SENESCYT)
    public string? OrcidId { get; set; }
    public string? ScopusId { get; set; }
    public string? GoogleScholarUrl { get; set; }
    public string? ResearchGateUrl { get; set; }
    public string? Especialidad { get; set; } // Para emparejamiento automático de revisores
    public string? GradoAcademicoMaximo { get; set; }
    
    // Configuración de Firma Electrónica (.p12)
    public bool AceptoTerminosFirma { get; set; } = false;
    public DateTime? FechaConsentimientoFirma { get; set; }
    
    // Preferencias y UI (JSON)
    public string? Configuracion { get; set; }

    // Token de suscripción iCal (antes inv_ical_tokens)
    public string? IcalToken { get; set; }
    public bool IcalTokenActivo { get; set; } = true;
    public DateTime? IcalFechaGenerado { get; set; }
    public DateTime? IcalFechaUltimoUso { get; set; }

    // Perfil de Firma Institucional (antes inv_user_signature_profiles)
    public string? FirmaImagenB64 { get; set; }
    public string? Iniciales { get; set; }
    public string? Cargo { get; set; }
    public string? Departamento { get; set; }
    public bool FirmaConfigurada { get; set; } = false;
    public DateTime? FirmaActualizadoEn { get; set; }
    
    public DateTime FechaRegistro { get; set; } = DateTime.UtcNow;
    public DateTime? FechaUltimoAcceso { get; set; }
    public int Version { get; set; } = 1;

    // Navegación
    public virtual User? User { get; set; }
}
