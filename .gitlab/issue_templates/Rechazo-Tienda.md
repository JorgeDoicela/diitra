---
name: Rechazo en Tienda de Aplicaciones
about: Registrar y resolver una observación o rechazo de Google Play o Apple App Store
title: 'fix(tiendas): corrección por observación de [Google Play / App Store]'
labels: 'type::bug, priority::alta'
---

## 1. Identificación del Rechazo
* **Tienda afectada:** [ ] Google Play  [ ] Apple App Store
* **Versión / Build rechazado:** (ej. `app-v1.0.2` - build 14)
* **Fecha de notificación:** AAAA-MM-DD

## 2. Motivo Oficial del Rechazo
> Pegar aquí el texto o captura del correo/consola enviado por los revisores (sin datos personales sensibles).

## 3. Checklist de Verificación de Políticas
- [ ] **Política de Privacidad:** ¿La URL es pública y accesible sin autenticación?
- [ ] **Data Safety / Nutrition Labels:** ¿Los datos declarados coinciden con lo que pide el código?
- [ ] **Permisos:** ¿Se eliminaron permisos innecesarios en el `AndroidManifest.xml` / `Info.plist`?
- [ ] **Credenciales de Prueba:** ¿El usuario y contraseña de prueba entregados a los revisores funcionan?
- [ ] **Guideline 4.2 (Apple):** ¿La app tiene valor nativo suficiente (no es solo una web sin conexión)?

## 4. Plan de Acción
1. Modificación requerida:
2. Responsable de la corrección:
3. Nuevo tag proyectado: `app-vX.Y.Z`
