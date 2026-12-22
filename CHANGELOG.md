# Changelog

Todas las notas de las versiones de este proyecto se documentan aquí.

## [0.4.1] - 2026-12-22

### Cambiado
- Restricción de carga de videos de ayuda a roles administrativos con justificación explícita de límite de 85 MB (`S5693`, #23).
- Aislamiento de IDs y bases de datos InMemory en pruebas unitarias de convocatorias, wizard y administración (#24).

## [0.4.0] - 2026-12-22

### Incorporado
- Centralización del directorio institucional SIGAFI (`ISigafiDirectoryService`) y horas de investigación (`ISigafiAcademicService`), convocatorias N:M (`inv_convocatoria_tipos`) y validación visual Geist (#18).
- Modernización del motor de firmas digitales, sellos institucionales (`InstitutionalStampGenerator`), alineación en tablas DIITRA y reordenamiento simplificado del perfil de firma (#19).
- Herramientas refactorizadas de presupuesto y cronograma por roles con reporte global, motor documental versionado con portafolio/trazabilidad, modo dual gestión-investigador y codificación institucional (#19).

### Cambiado
- Alineación del flujo de innovación y proyectos CACES, bloqueo de plantillas y consolidación de flujos de equipo y grupos con validaciones de dominio y pruebas unitarias (#19).
- Migración de logos web a WebP y corrección de recursos embebidos `cid` en bitácora de correos (#19).

## [0.3.0] - 2026-12-15

### Incorporado
- Unificación de tablas transversales `doc_*` multi-sistema con discriminador `id_sistema`, aislamiento EF Core (`HasQueryFilter` + `SystemScopeSaveChangesInterceptor`) y firma compartida portátil en `doc_user_signature_profiles` (#11).
- Pruebas unitarias de aislamiento multi-sistema, perfiles de firma y filtros de periodo en `ReportsController` (#14, #15).

### Cambiado
- Actualización de la plantilla institucional de CI/CD y flujos GitLab a la versión `1.1.0` (#12).
- Corrección de advertencia `CA1822` en `DiitraContext.CurrentSistemaId` y cumplimiento de Quality Gate de SonarQube (#14).

### Eliminado
- Configuración, plantillas, módulos de CI y scripts relacionados con aplicación móvil (#13).

## [0.2.0] - 2026-12-11

### Incorporado
- Gestión de tipos de convocatoria con popover flotante, edición inline y opción de deshacer en tipos y grupos (#8).
- Centralización de servicios SIGAFI, periodos académicos, borradores locales, catálogos y utilidades con pruebas unitarias (#8).
- Integración de análisis estático y Quality Gate con SonarQube mediante plantilla CI/CD v2.1.0 (#5).

### Cambiado
- Esquema `inv_` depurado a 55 tablas y migración de datos LOPDP a SIGAFI (#6).
- RBAC de DIITRA alineado al estándar SIGAFI conservando control de SuperAdmin en código (#6).
- Normalización de rutas a ASCII para compatibilidad con SonarQube (#5).
- Estabilización de ciclo de vida y estilos de toasts, ajuste de menú y límite de periodos (#8).

## [0.1.0] - 2026-11-24

### Incorporado
- Primera versión en GitLab (`istpet/diitra/istpet-diitra`).
- Adopción de la plantilla institucional ISTPET para CI/CD y despliegue automatizado en IIS.
- Contrato de salud institucional `GET /health/live` y `GET /health/ready` en backend ASP.NET Core.
- Estandarización de monorepo con `backend/` (.NET 8 Clean Architecture), `web/` (React + Vite) y `mobile/` (React Native Expo).
- Soporte nativo para IIS mediante HashRouter en portal web y compatibilidad OAuth2 Microsoft.
