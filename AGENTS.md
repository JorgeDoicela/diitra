# AGENTS.md

Reglas para agentes de IA (y personas) que trabajan en este repositorio. Idioma: **español** en código, commits, documentos y mensajes.

> **Al incorporar una app**: reemplaza todo lo que esté entre `<...>`, borra las filas de los componentes que no uses y elimina este aviso. Plantilla base: [istpet/demos/plantilla-apps-moviles](https://gitlab.istpet.edu.ec/istpet/demos/plantilla-apps-moviles) 2.0.

---

## Qué es

<Una o dos frases: qué hace la app, para quién y qué componentes tiene.> Más contexto en [README.md](README.md).

- **Repositorio**: `<grupo>/<proyecto>` en el GitLab institucional.
- **Reglas del flujo Git**: se incluyen desde [istpet/demos/plantillas](https://gitlab.istpet.edu.ec/istpet/demos/plantillas); no se copian.

---

## Estructura

```
backend/            API .NET (IIS /api<APP>)
web/                Portal web (IIS /app<APP>)
mobile/             App móvil y PWA (IIS /pwa<APP> + tiendas por Fastlane)
deploy/             Despliegue a IIS por SSH y CA interna
scripts/            Verificación del contrato de la plantilla
docs/decisiones/    Decisiones de arquitectura (ADR)
.gitlab-ci.yml      Pipeline raíz: SOLO se edita el bloque "Configuración por App"
.gitlab/ci/         Módulos de la plantilla: no se editan, se copian al actualizar
```

---

## Stack

| Componente | Tecnología | Carpeta |
| :--- | :--- | :--- |
| Backend | <.NET X, Clean Architecture, EF Core, MySQL> | `backend/` |
| Web | <Angular / React / Vue / ...> | `web/` |
| Móvil | <Expo / Capacitor / React Native / Flutter / Kotlin / Swift> (`MOVIL_FRAMEWORK`) | `mobile/` |
| Base de datos | <MySQL `esquema`> | — |

---

## Comandos

```bash
# Backend
dotnet build <backend/App.sln>
dotnet test <backend/App.sln> --filter "<BACKEND_FILTRO_PRUEBAS>"

# Web y móvil: el mismo contrato que usa el CI
npm --prefix web run ci:test
npm --prefix web run ci:build
npm --prefix mobile run ci:test
npm --prefix mobile run ci:build

# Contrato de la plantilla (antes de un MR que toque CI, deploy/ o la estructura)
bash scripts/verificar-app-movil.sh .
```

Ejecutar compilación y pruebas antes de dar una tarea por terminada, y reportar la salida real.

---

## CI/CD (GitLab)

| Evento | Resultado |
| :--- | :--- |
| Merge request | Validaciones `gitflow` y `gitleaks` + pruebas de los módulos activos |
| Push a `develop` | Despliegue a **desarrollo** |
| Push a `main` | Despliegue a **staging** |
| Tag `vX.Y.Z` | Despliegue a **producción** (API + web + PWA) |
| Tag `app-vX.Y.Z` | Compilación y subida a tiendas (Android / iOS) |

- La configuración de la app vive **solo** en el bloque *Configuración por App* de `.gitlab-ci.yml` (`APP_NOMBRE`, `MODULO_*`, `MOVIL_FRAMEWORK`, rutas, imágenes, entornos).
- Contrato de componentes: `package.json` define `ci:test` y `ci:build`; sin npm, se usan `*_PRUEBAS`, `*_CONSTRUIR` e `*_INSTALAR`. La ruta pública llega en `BASE_HREF`.
- Secretos (`DEPLOY_*`, `TAG_TOKEN`, `KEYSTORE_*`, llaves de tiendas) solo en **Settings > CI/CD > Variables** y **Secure Files**.

---

## Ramas, commits y merge requests

Convención institucional (`istpet/demos/plantillas`); el pipeline la valida.

- **Issue primero**, con plantilla, milestone y label `type::*`.
- Ramas permanentes: `main` y `develop`, protegidas; todo entra por MR.
- Trabajo (desde y hacia `develop`): `feature/<id>-slug`, `bugfix/<id>-slug`, `chore/<id>-slug`.
- Hacia `main`: `release/<mayor>.<menor>` y `hotfix/<id>-slug` (solo Maintainers).
- Commits: asunto de 10 a 72 caracteres que diga qué cambia; prefijo `feat:`/`fix:`/`docs:`/`chore:` opcional.
- MR con `Closes #<id>`, el milestone del issue, label `type::*` y revisor. Mergea un Maintainer con pipeline verde.

---

## Reglas

- **No datos reales**: ninguna cédula, nombre ni correo reales en código, pruebas, capturas ni documentos. Usar datos ficticios evidentes (`1700000000`, `Estudiante Ejemplo`).
- **Decisiones nuevas -> ADR** en `docs/decisiones/` antes de ejecutar las tareas que dependen de ella.
- Sin lógica de negocio fuera de lo que pida el issue.
- **CI reproducible**: imágenes con versión explícita (nunca `latest`) e `include` con `ref` fijo.
- **No editar `.gitlab/ci/`** en la app: si un módulo necesita un cambio, se propone en la plantilla y se copia la nueva versión.
- **Mover sin alterar**: reorganizar con `git mv`; al editar textos con tildes, conservar UTF-8 y los finales de línea de `.gitattributes`.

---

## Qué NO hacer

- **No cambiar la configuración de GitLab** (ramas protegidas, variables y Secure Files, integraciones con tiendas, runners, miembros, environments) sin pedido expreso del responsable.
- **No modificar las reglas globales** de `istpet/demos/plantillas` desde este repositorio.
- **No tocar secretos** ni desactivar `gitleaks`; nunca versionar `.jks`, `.keystore`, `.p12` ni `.mobileprovision`.
- **No usar datos personales reales.**
- **No saltarse hooks ni checks (`--no-verify`) ni reescribir historial compartido.** Nunca `push --force` a `main` ni a `develop`.
