# Estado del Repositorio — DIITRA

## Plantilla CI/CD institucional

- **Plantilla base:** `istpet/demos/plantilla-apps-moviles`
- **Versión adoptada:** `2.1.0`
- **Módulo de calidad:** SonarQube (`.gitlab/ci/sonarqube.gitlab-ci.yml`, `SONAR_BLOQUEA: "true"`, `SONAR_PROJECT_KEY: "$CI_PROJECT_PATH_SLUG"`)

## Módulos activos

| Componente | Variable CI | Estado | Tecnología |
| :--- | :--- | :--- | :--- |
| Backend API | `MODULO_BACKEND` | Activo (`true`) | ASP.NET Core .NET 8 (Clean Architecture, EF Core, Pomelo MySQL) |
| Portal Web | `MODULO_WEB` | Activo (`true`) | React 19, Vite 8, TypeScript, HashRouter |
| PWA | `MODULO_PWA` | Inactivo (`false`) | — |
| Android | `MODULO_ANDROID` | Inactivo (`false`) | — |
| iOS | `MODULO_IOS` | Inactivo (`false`) | — |

## Entornos de despliegue

- **Desarrollo (`develop`):** IIS en `WEB-ISTPET` (`/appDiitra/` y `/apiDiitra`, pool `pool-Diitra-Dev`).
- **Staging (`main`):** Pendiente de habilitación de variables de entorno en GitLab.
- **Producción (tags `vX.Y.Z`):** Pendiente de habilitación de variables de entorno en GitLab.
