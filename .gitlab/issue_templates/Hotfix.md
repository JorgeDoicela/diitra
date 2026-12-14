Revisor:

<!-- Escribe @usuario tras Revisor y selecciona la persona asignada al issue en GitLab. Pueden coincidir. -->

<!-- Hotfix = producción está rota AHORA. Si puede esperar al próximo corte, usa Bug. -->

## Impacto en producción

Qué está roto, desde qué hora y a quién afecta.

## Mitigación aplicada

Qué se hizo para aguantar mientras se arregla (reinicio, rollback, workaround).
Si no se hizo nada, dilo.

## Causa

Qué lo provocó. Si aún no se sabe, escribir "en investigación" y actualizar.

## Fix

- Rama: `hotfix/<id-de-este-issue>-slug` — ej. `hotfix/56-cert-vencido`
- Target del MR: `main` (el pipeline rechaza cualquier otro destino para un hotfix)

## Seguimiento

- [ ] Producción verificada después del merge
- [ ] Tag de parche creado (`vX.Y.Z`)
- [ ] Issue de seguimiento para la causa de fondo, si el fix fue un parche

/label ~"type::hotfix" ~"priority::high" ~"status::doing"
