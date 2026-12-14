<!-- Selecciona asignado y revisor del MR y el mismo milestone del issue. La misma persona puede cubrir ambos roles. -->

<!-- Solo para ramas release/x.y. Vincula el issue del corte. -->

## Issue del corte

Closes #

## Versión

`vX.Y.Z`

## Milestone

## Contenido

Lista de lo que entra. Copia los MRs del milestone.

-

## Checklist de corte

- [ ] `CHANGELOG.md` actualizado con la versión y la fecha
- [ ] Todos los MRs del milestone ya están en esta rama
- [ ] Pipeline verde
- [ ] Tag anotado creado después del merge: `git tag -a vX.Y.Z -m "vX.Y.Z"`
- [ ] Milestone cerrado

## Vuelta atrás

/label ~"type::release"
