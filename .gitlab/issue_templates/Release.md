<!--
Un issue por corte de versión. Lo abre y lo cierra un Maintainer.
Solo hace falta rama release/x.y si hay que estabilizar varios días;
si el corte sale de main directo, este issue basta.
-->

## Versión

`vX.Y.Z`

## Milestone que se cierra

`2026-SNN` o `vX.Y.Z`

## Contenido

Issues y MRs que entran. Pega la lista del milestone.

-

## Checklist de corte

- [ ] Todos los MRs del milestone mergeados
- [ ] Issues abiertos del milestone movidos al siguiente o cerrados
- [ ] `main` con pipeline verde
- [ ] `CHANGELOG.md` actualizado
- [ ] Tag `vX.Y.Z` creado **automáticamente** por `etiquetar:release` tras fusionar la release (verificar que existe; no crearlo a mano)
- [ ] Imagen publicada en Harbor con el tag de versión
- [ ] Desplegado y verificado
- [ ] Milestone cerrado en GitLab

## Vuelta atrás

Cómo se revierte si el despliegue sale mal (tag anterior, `helm rollback`, etc.).

/label ~"type::chore"
