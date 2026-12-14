<!-- Selecciona asignado y revisor del MR y el mismo milestone del issue. La misma persona puede cubrir ambos roles. -->

<!-- Solo para ramas hotfix/*. El destino debe ser main. -->

## Incidente

Qué está roto en producción y desde cuándo.

## Issue

Closes #

## Fix mínimo

Qué cambia. Un hotfix arregla el incidente y nada más: lo demás va en otro MR.

## Verificación en producción

Cómo se comprueba después del merge, y quién lo hace.

1.
2.

## Vuelta atrás

Tag o comando exacto para revertir si empeora.

## Checklist

- [ ] El MR apunta a `main`
- [ ] Alcance mínimo: no hay refactors ni mejoras colgadas
- [ ] Milestone asignado
- [ ] Labels `type::hotfix` y `priority::high`
- [ ] Pipeline verde
- [ ] Maintainer revisando ahora (no queda esperando)
- [ ] Issue de seguimiento abierto si el fix fue un parche

/label ~"type::hotfix" ~"priority::high"
