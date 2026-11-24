# Cómo se trabaja en este proyecto

Reglas comunes a todos los proyectos de `istpet`. La versión completa y las
plantillas están en [`istpet/plantillas`](https://gitlab.istpet.edu.ec/istpet/plantillas).

## Regla corta

Nadie hace `git push origin main`. Todo cambio entra por merge request, con un
issue detrás.

## 1. Issue primero

Antes de escribir código hay un issue con:

- plantilla elegida (Feature, Bug, Hotfix, Chore),
- **milestone** (el sprint o corte al que pertenece),
- label `type::*`.

Si no sabes en qué milestone va, todavía no toca hacerlo.

## 2. Rama

```bash
git switch main
git pull --ff-only origin main
git switch -c feature/12-login-institucional
```

| Tipo | Cuándo |
|---|---|
| `feature/<id>-slug` | nueva capacidad |
| `bugfix/<id>-slug` | defecto que puede esperar al próximo corte |
| `hotfix/<id>-slug` | producción rota ahora; solo Maintainers; siempre a `main` |
| `chore/<id>-slug` | CI, dependencias, documentación, limpieza |

`<id>` es el número del issue sin `#`. Slug en minúsculas con guiones.

## 3. Commits

El asunto (primera línea) dice **qué cambia**, entre 10 y 72 caracteres:

```text
bien:  Validar cédula ecuatoriana en el registro de alumnos
mal:   fix
mal:   cambios
```

El pipeline rechaza los asuntos vacíos de contenido. Si ya los pusheaste:

```bash
git rebase -i HEAD~3      # marca 'reword' en los que toque
git push --force-with-lease
```

Nunca `--force` a secas, y nunca sobre `main`.

## 4. Merge request

La descripción se rellena sola con la plantilla. Completa:

- `Closes #<id>` — sin esto el issue no se cierra y el pipeline falla,
- el mismo **milestone** del issue,
- el label `type::*`,
- un revisor.

El pipeline valida rama, `Closes`, milestone, label, mensajes de commit y
ausencia de secretos. Si un job de `validar` falla, arréglalo: no está ahí para
adornar.

Ojo: editar la descripción del MR no relanza el pipeline. Dale a *Run pipeline*
o pushea de nuevo.

## 5. Merge

Mergea un Maintainer, con pipeline verde y conversaciones resueltas. El issue se
cierra solo por el `Closes #`.

## Si te bloqueas

Comenta en el issue con `status::blocked` y di qué te falta. Una rama parada tres
semanas sin explicación es peor que un issue reabierto.
