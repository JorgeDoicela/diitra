<!-- Selecciona asignado y revisor del MR y el mismo milestone del issue. La misma persona puede cubrir ambos roles. -->

## Qué cambia

Una o dos frases en lenguaje humano. El diff ya cuenta el "cómo".

## Issue

<!-- Obligatorio. Sin esto el pipeline falla y el issue no se cierra al mergear. -->
Closes #

## Cómo probar

Pasos para que el revisor lo verifique sin preguntarte.

1.
2.

## Notas para el revisor

Decisiones discutibles, deuda que dejas a propósito, partes que quieres que mire con lupa.

## Checklist

- [ ] La rama sigue la convención `<tipo>/<id-issue>-slug`
- [ ] Milestone asignado (el mismo del issue)
- [ ] Label `type::*` puesto
- [ ] Sin secretos, `.env` ni credenciales en el diff
- [ ] Pipeline verde
- [ ] Revisor asignado

<!--
El pipeline (gitflow) valida rama, "Closes #", milestone, label y mensajes de commit.
Si algo de eso falla, arréglalo y vuelve a correr el job: no lo saltes.
-->
