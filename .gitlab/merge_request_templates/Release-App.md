---
name: Release de Aplicación Móvil
about: Preparar una nueva versión para distribución en Tiendas y PWA
title: 'release(app): versión X.Y.Z'
---

## 1. Resumen de la Versión
* **Versión visible (`versionName`):** `X.Y.Z`
* **Código numérico de compilación (`versionCode`):** (debe ser mayor al de la release anterior)
* **Tag que se creará tras el merge:** `app-vX.Y.Z`

## 2. Checklist Técnico Obligatorio
- [ ] Se probó el carnet digital / QR en dispositivos reales (Android e iOS).
- [ ] No se incluyó ninguna credencial ni archivo `.jks` en los commits.
- [ ] La versión PWA compila sin errores (`npm run build:pwa`).
- [ ] Se probó la autenticación y la lectura de datos contra la API de Staging.
- [ ] Fastlane pasó la verificación de sintaxis (`bundle exec fastlane android --help` o similar).

## 3. Notas de la Versión (Changelog para la Play Store)
> Escribir aquí el texto breve en español que verán los estudiantes y docentes al actualizar:
* Novedad 1:
* Corrección 2:
