-- =============================================================================
-- RBAC INSTITUCIONAL DIITRA EN SIGAFI (PRODUCCIÓN Y DESARROLLO)
-- =============================================================================
-- Script 100% idempotente y seguro para producción:
--   - Alinea el sistema DIITRA al estándar de nomenclatura en minúsculas de SIGAFI
--     (igual que grecuh, bien, gacad, gadmi, bita).
--   - Unifica la administración en un único rol: diitra_admin (sin super_admin).
--   - Preserva los idRol y las asignaciones existentes en rbac_usuario_rol.
--   - Corrige permisos excesivos en diitra_docente (revoca aprobar y asignar).
--   - Tablas RBAC compartidas en sigafi_es (rbac_sistema, rbac_rol, rbac_modulo,
--     rbac_operacion, rbac_usuario_rol): este script opera únicamente sobre el
--     sistema 'diitra' sin duplicar tablas ni afectar a 'dosier' ni otros sistemas.
-- =============================================================================

SET SQL_SAFE_UPDATES = 0;

START TRANSACTION;

-- -----------------------------------------------------------------------------
-- 1. SISTEMA EN rbac_sistema (convención minúsculas: 'diitra')
-- -----------------------------------------------------------------------------
UPDATE rbac_sistema
SET codigo  = 'diitra',
    detalle = 'Dpto. Investigación e Innovación Traversari'
WHERE LOWER(codigo) = 'diitra';

INSERT INTO rbac_sistema (codigo, detalle, url, icono)
SELECT 'diitra', 'Dpto. Investigación e Innovación Traversari', NULL, NULL
FROM DUAL
WHERE NOT EXISTS (
    SELECT 1 FROM rbac_sistema WHERE LOWER(codigo) = 'diitra'
);

SET @id_sistema_diitra := (
    SELECT idSistema FROM rbac_sistema WHERE LOWER(codigo) = 'diitra' LIMIT 1
);

-- -----------------------------------------------------------------------------
-- 2. ROLES OFICIALES EN rbac_rol (convención minúsculas: diitra_*)
--    Normaliza códigos existentes en mayúsculas preservando idRol y FKs.
-- -----------------------------------------------------------------------------
UPDATE rbac_rol SET codigo_rol = 'diitra_admin',           Nombre = 'Administrador DIITRA',        esActivo = 1 WHERE LOWER(codigo_rol) = 'diitra_admin';
UPDATE rbac_rol SET codigo_rol = 'diitra_docente',         Nombre = 'Docente Investigador DIITRA', esActivo = 1 WHERE LOWER(codigo_rol) = 'diitra_docente';
UPDATE rbac_rol SET codigo_rol = 'diitra_estudiante',      Nombre = 'Estudiante DIITRA',           esActivo = 1 WHERE LOWER(codigo_rol) = 'diitra_estudiante';
UPDATE rbac_rol SET codigo_rol = 'diitra_revisor_externo', Nombre = 'Revisor Externo DIITRA',      esActivo = 1 WHERE LOWER(codigo_rol) = 'diitra_revisor_externo';

INSERT INTO rbac_rol (Nombre, codigo_rol, esActivo)
SELECT 'Administrador DIITRA', 'diitra_admin', 1
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_admin');

INSERT INTO rbac_rol (Nombre, codigo_rol, esActivo)
SELECT 'Docente Investigador DIITRA', 'diitra_docente', 1
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_docente');

INSERT INTO rbac_rol (Nombre, codigo_rol, esActivo)
SELECT 'Estudiante DIITRA', 'diitra_estudiante', 1
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_estudiante');

INSERT INTO rbac_rol (Nombre, codigo_rol, esActivo)
SELECT 'Revisor Externo DIITRA', 'diitra_revisor_externo', 1
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_revisor_externo');

SET @id_rol_admin    := (SELECT idRol FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_admin' LIMIT 1);
SET @id_rol_docente  := (SELECT idRol FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_docente' LIMIT 1);
SET @id_rol_est      := (SELECT idRol FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_estudiante' LIMIT 1);
SET @id_rol_revisor  := (SELECT idRol FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_revisor_externo' LIMIT 1);

-- -----------------------------------------------------------------------------
-- 3. MÓDULOS DE DIITRA EN rbac_modulos (convención minúsculas)
-- -----------------------------------------------------------------------------
UPDATE rbac_modulos
SET Nombre   = LOWER(TRIM(Nombre)),
    esActivo = 1
WHERE id_sistema = @id_sistema_diitra
  AND LOWER(TRIM(Nombre)) IN ('proyectos', 'convocatorias', 'configuracion', 'usuarios');

INSERT INTO rbac_modulos (id_sistema, Nombre, esActivo)
SELECT @id_sistema_diitra, 'proyectos', 1 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM rbac_modulos WHERE id_sistema = @id_sistema_diitra AND LOWER(Nombre) = 'proyectos');

INSERT INTO rbac_modulos (id_sistema, Nombre, esActivo)
SELECT @id_sistema_diitra, 'convocatorias', 1 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM rbac_modulos WHERE id_sistema = @id_sistema_diitra AND LOWER(Nombre) = 'convocatorias');

INSERT INTO rbac_modulos (id_sistema, Nombre, esActivo)
SELECT @id_sistema_diitra, 'configuracion', 1 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM rbac_modulos WHERE id_sistema = @id_sistema_diitra AND LOWER(Nombre) = 'configuracion');

INSERT INTO rbac_modulos (id_sistema, Nombre, esActivo)
SELECT @id_sistema_diitra, 'usuarios', 1 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM rbac_modulos WHERE id_sistema = @id_sistema_diitra AND LOWER(Nombre) = 'usuarios');

SET @mod_proyectos     := (SELECT idModulos FROM rbac_modulos WHERE id_sistema = @id_sistema_diitra AND LOWER(Nombre) = 'proyectos' LIMIT 1);
SET @mod_convocatorias := (SELECT idModulos FROM rbac_modulos WHERE id_sistema = @id_sistema_diitra AND LOWER(Nombre) = 'convocatorias' LIMIT 1);
SET @mod_configuracion := (SELECT idModulos FROM rbac_modulos WHERE id_sistema = @id_sistema_diitra AND LOWER(Nombre) = 'configuracion' LIMIT 1);
SET @mod_usuarios      := (SELECT idModulos FROM rbac_modulos WHERE id_sistema = @id_sistema_diitra AND LOWER(Nombre) = 'usuarios' LIMIT 1);

-- -----------------------------------------------------------------------------
-- 4. OPERACIONES EN rbac_operaciones (reutiliza base SIGAFI en minúsculas)
--    Normaliza únicamente operaciones exclusivas de DIITRA (postular, asignar)
--    sin alterar operaciones compartidas con otros sistemas (ej. DOSIER).
-- -----------------------------------------------------------------------------
UPDATE rbac_operaciones
SET NombreOperacion = LOWER(TRIM(NombreOperacion))
WHERE LOWER(TRIM(NombreOperacion)) IN ('postular', 'asignar');

INSERT INTO rbac_operaciones (NombreOperacion)
SELECT 'ver' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'ver');
INSERT INTO rbac_operaciones (NombreOperacion)
SELECT 'editar' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'editar');
INSERT INTO rbac_operaciones (NombreOperacion)
SELECT 'crear' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'crear');
INSERT INTO rbac_operaciones (NombreOperacion)
SELECT 'aprobar' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'aprobar');
INSERT INTO rbac_operaciones (NombreOperacion)
SELECT 'gestionar' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'gestionar');
INSERT INTO rbac_operaciones (NombreOperacion)
SELECT 'reportes' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'reportes');
INSERT INTO rbac_operaciones (NombreOperacion)
SELECT 'postular' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'postular');
INSERT INTO rbac_operaciones (NombreOperacion)
SELECT 'asignar' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'asignar');

SET @op_ver       := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'ver' LIMIT 1);
SET @op_editar    := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'editar' LIMIT 1);
SET @op_crear     := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'crear' LIMIT 1);
SET @op_aprobar   := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'aprobar' LIMIT 1);
SET @op_gestionar := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'gestionar' LIMIT 1);
SET @op_reportes  := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'reportes' LIMIT 1);
SET @op_postular  := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'postular' LIMIT 1);
SET @op_asignar   := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'asignar' LIMIT 1);

-- -----------------------------------------------------------------------------
-- 5. RELACIONES MÓDULO-OPERACIÓN EN rbac_modulos_operaciones
-- -----------------------------------------------------------------------------
INSERT INTO rbac_modulos_operaciones (idModulos, idOperaciones, fecha_creacion, esActivo)
SELECT pair.idMod, pair.idOp, CURDATE(), 1
FROM (
    SELECT @mod_proyectos AS idMod, @op_ver AS idOp
    UNION ALL SELECT @mod_proyectos, @op_crear
    UNION ALL SELECT @mod_proyectos, @op_editar
    UNION ALL SELECT @mod_proyectos, @op_aprobar
    UNION ALL SELECT @mod_proyectos, @op_gestionar
    UNION ALL SELECT @mod_proyectos, @op_reportes
    UNION ALL SELECT @mod_proyectos, @op_postular
    UNION ALL SELECT @mod_proyectos, @op_asignar
    UNION ALL SELECT @mod_convocatorias, @op_crear
    UNION ALL SELECT @mod_configuracion, @op_ver
    UNION ALL SELECT @mod_configuracion, @op_editar
    UNION ALL SELECT @mod_configuracion, @op_reportes
    UNION ALL SELECT @mod_usuarios, @op_ver
) AS pair
WHERE NOT EXISTS (
    SELECT 1
    FROM rbac_modulos_operaciones mo
    WHERE mo.idModulos = pair.idMod AND mo.idOperaciones = pair.idOp
);

-- -----------------------------------------------------------------------------
-- 6. MATRIZ DE PERMISOS POR ROL EN rbac_rol_modulo_operacion
-- -----------------------------------------------------------------------------

-- 6.1 diitra_admin: acceso completo a todos los módulos/operaciones de diitra
INSERT INTO rbac_rol_modulo_operacion (idModulosOperaciones, idRol, fecha_asignacion, esActivo)
SELECT mo.idModulosOperaciones, @id_rol_admin, CURDATE(), 1
FROM rbac_modulos_operaciones mo
JOIN rbac_modulos m ON m.idModulos = mo.idModulos
WHERE m.id_sistema = @id_sistema_diitra
  AND mo.esActivo = 1
  AND NOT EXISTS (
      SELECT 1 FROM rbac_rol_modulo_operacion rmo
      WHERE rmo.idRol = @id_rol_admin AND rmo.idModulosOperaciones = mo.idModulosOperaciones
  );

UPDATE rbac_rol_modulo_operacion rmo
JOIN rbac_modulos_operaciones mo ON mo.idModulosOperaciones = rmo.idModulosOperaciones
JOIN rbac_modulos m ON m.idModulos = mo.idModulos
SET rmo.esActivo = 1, rmo.fecha_modificacion = CURDATE(), rmo.fecha_desactivacion = NULL
WHERE rmo.idRol = @id_rol_admin
  AND m.id_sistema = @id_sistema_diitra;

-- 6.2 diitra_docente: proyectos (ver, crear, editar, postular, gestionar, reportes) + configuracion (ver)
--     Desactiva permisos administrativos indebidos (aprobar, asignar, usuarios, configuracion:editar, etc.)
INSERT INTO rbac_rol_modulo_operacion (idModulosOperaciones, idRol, fecha_asignacion, esActivo)
SELECT mo.idModulosOperaciones, @id_rol_docente, CURDATE(), 1
FROM rbac_modulos_operaciones mo
JOIN rbac_modulos m ON m.idModulos = mo.idModulos
JOIN rbac_operaciones o ON o.idOperaciones = mo.idOperaciones
WHERE m.id_sistema = @id_sistema_diitra
  AND (
      (LOWER(m.Nombre) = 'proyectos' AND LOWER(o.NombreOperacion) IN ('ver', 'crear', 'editar', 'postular', 'gestionar', 'reportes'))
      OR (LOWER(m.Nombre) = 'configuracion' AND LOWER(o.NombreOperacion) = 'ver')
  )
  AND NOT EXISTS (
      SELECT 1 FROM rbac_rol_modulo_operacion rmo
      WHERE rmo.idRol = @id_rol_docente AND rmo.idModulosOperaciones = mo.idModulosOperaciones
  );

UPDATE rbac_rol_modulo_operacion rmo
JOIN rbac_modulos_operaciones mo ON mo.idModulosOperaciones = rmo.idModulosOperaciones
JOIN rbac_modulos m ON m.idModulos = mo.idModulos
JOIN rbac_operaciones o ON o.idOperaciones = mo.idOperaciones
SET rmo.esActivo = 0,
    rmo.fecha_modificacion = CURDATE(),
    rmo.fecha_desactivacion = CURDATE()
WHERE rmo.idRol = @id_rol_docente
  AND m.id_sistema = @id_sistema_diitra
  AND NOT (
      (LOWER(m.Nombre) = 'proyectos' AND LOWER(o.NombreOperacion) IN ('ver', 'crear', 'editar', 'postular', 'gestionar', 'reportes'))
      OR (LOWER(m.Nombre) = 'configuracion' AND LOWER(o.NombreOperacion) = 'ver')
  );

-- 6.3 diitra_estudiante: proyectos (ver, postular)
INSERT INTO rbac_rol_modulo_operacion (idModulosOperaciones, idRol, fecha_asignacion, esActivo)
SELECT mo.idModulosOperaciones, @id_rol_est, CURDATE(), 1
FROM rbac_modulos_operaciones mo
JOIN rbac_modulos m ON m.idModulos = mo.idModulos
JOIN rbac_operaciones o ON o.idOperaciones = mo.idOperaciones
WHERE m.id_sistema = @id_sistema_diitra
  AND LOWER(m.Nombre) = 'proyectos'
  AND LOWER(o.NombreOperacion) IN ('ver', 'postular')
  AND NOT EXISTS (
      SELECT 1 FROM rbac_rol_modulo_operacion rmo
      WHERE rmo.idRol = @id_rol_est AND rmo.idModulosOperaciones = mo.idModulosOperaciones
  );

-- 6.4 diitra_revisor_externo: proyectos (ver, editar)
INSERT INTO rbac_rol_modulo_operacion (idModulosOperaciones, idRol, fecha_asignacion, esActivo)
SELECT mo.idModulosOperaciones, @id_rol_revisor, CURDATE(), 1
FROM rbac_modulos_operaciones mo
JOIN rbac_modulos m ON m.idModulos = mo.idModulos
JOIN rbac_operaciones o ON o.idOperaciones = mo.idOperaciones
WHERE m.id_sistema = @id_sistema_diitra
  AND LOWER(m.Nombre) = 'proyectos'
  AND LOWER(o.NombreOperacion) IN ('ver', 'editar')
  AND NOT EXISTS (
      SELECT 1 FROM rbac_rol_modulo_operacion rmo
      WHERE rmo.idRol = @id_rol_revisor AND rmo.idModulosOperaciones = mo.idModulosOperaciones
  );

COMMIT;

SET SQL_SAFE_UPDATES = 1;

-- -----------------------------------------------------------------------------
-- 7. REFERENCIA PARA ASIGNACIÓN DEL ADMINISTRADOR INICIAL EN PRODUCCIÓN
--    (Descomentar y reemplazar '1700000000' por el idSigafi/cédula del usuario)
-- -----------------------------------------------------------------------------
-- INSERT INTO rbac_usuario_rol (idUsuario, idRol, fecha_creacion, esActivo)
-- SELECT u.idUsuario, r.idRol, CURDATE(), 1
-- FROM usuarios u
-- JOIN rbac_rol r ON LOWER(r.codigo_rol) = 'diitra_admin'
-- WHERE u.idSigafi = '1700000000'
--   AND NOT EXISTS (
--       SELECT 1 FROM rbac_usuario_rol ur
--       WHERE ur.idUsuario = u.idUsuario AND ur.idRol = r.idRol
--   );
--
-- UPDATE rbac_usuario_rol ur
-- JOIN usuarios u ON u.idUsuario = ur.idUsuario
-- JOIN rbac_rol r ON r.idRol = ur.idRol
-- SET ur.esActivo = 1,
--     ur.fecha_modificacion = CURDATE()
-- WHERE u.idSigafi = '1700000000'
--   AND LOWER(r.codigo_rol) = 'diitra_admin'
--   AND COALESCE(ur.esActivo, 0) = 0;
