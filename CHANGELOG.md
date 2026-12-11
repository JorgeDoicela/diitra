# Changelog

Todas las notas de las versiones de este proyecto se documentan aquí.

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
