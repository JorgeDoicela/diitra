<!-- Solo para ramas release/x.y. Estos MR no cierran un issue de trabajo. -->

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
- [ ] `CHANGELOG.md` tiene como **primera** entrada `## [X.Y.Z]` (el tag lo crea solo `etiquetar:release` al fusionar, con esa versión; `X.Y` debe coincidir con `release/X.Y`)
- [ ] Al fusionar se despliegan staging y, con el tag, **producción sin paso manual**: confirmar que staging ya se probó con este código
- [ ] Milestone cerrado

## Vuelta atrás

/label ~"type::chore"
