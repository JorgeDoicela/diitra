# AGENTS.md

Reglas para agentes de IA (y personas) que trabajan en este repositorio. Idioma: **español** en código, commits, documentos y mensajes.

---

## Qué es

Sistema de gestión del ciclo de vida de proyectos de investigación, desarrollo tecnológico e innovación (DIITRA) del ISTPET, compuesto por API REST en .NET 8 y portal web SPA en React + Vite. Más contexto en [README.md](README.md).

- **Repositorio**: `istpet/diitra/istpet-diitra` en el GitLab institucional.
- **Reglas del flujo Git**: se incluyen desde [istpet/demos/plantillas](https://gitlab.istpet.edu.ec/istpet/demos/plantillas); no se copian.

---

## Estructura

```
backend/            API .NET 8 (IIS /apiDiitra)
web/                Portal web React + Vite (IIS /appDiitra)
deploy/             Despliegue a IIS por SSH y CA interna
scripts/            Scripts de base de datos, despliegue y verificación
docs/               Documentación técnica del sistema
.gitlab-ci.yml      Pipeline raíz: SOLO se edita el bloque "Configuración por App"
.gitlab/ci/         Módulos de CI (backend, web, común, SonarQube)
```

---

## Stack

| Componente | Tecnología | Carpeta |
| :--- | :--- | :--- |
| Backend | .NET 8, Clean Architecture, EF Core, Pomelo MySQL | `backend/` |
| Web | React 18, Vite, TypeScript | `web/` |
| Base de datos | MySQL `sigafi_es` | — |

---

## Comandos

```bash
# Backend
dotnet build backend/Diitra.sln
dotnet test backend/Diitra.sln

# Web: el mismo contrato que usa el CI
npm --prefix web run ci:test
npm --prefix web run ci:build

# Verificación de contrato del repositorio
bash scripts/verificar-app.sh .
```

Ejecutar compilación y pruebas antes de dar una tarea por terminada, y reportar la salida real.

---

## CI/CD (GitLab)

| Evento | Resultado |
| :--- | :--- |
| Merge request | Validaciones `gitflow` y `gitleaks` + pruebas de los módulos activos |
| Push a `develop` | Despliegue a **desarrollo** |
| Push a `main` | Despliegue a **staging** |
| Tag `vX.Y.Z` | Despliegue a **producción** (API + web) |

- La configuración de la app vive **solo** en el bloque *Configuración por App* de `.gitlab-ci.yml` (`APP_NOMBRE`, `MODULO_*`, rutas, imágenes, entornos).
- Contrato de componentes: `package.json` define `ci:test` y `ci:build`; sin npm, se usan `*_PRUEBAS`, `*_CONSTRUIR` e `*_INSTALAR`. La ruta pública llega en `BASE_HREF`.
- Secretos (`DEPLOY_*`, `TAG_TOKEN`) solo en **Settings > CI/CD > Variables** y **Secure Files**.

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
