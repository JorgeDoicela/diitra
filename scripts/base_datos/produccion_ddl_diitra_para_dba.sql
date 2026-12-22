-- =============================================================================
-- DIITRA + Plataforma Documental Transversal (doc_*) — SCRIPT DDL PURO (PRODUCCION)
-- Base de datos: sigafi_es | Compatible con MySQL 5.7+ / 8.0+ / MariaDB 10.5+
--
-- CONTENIDO (SOLO ESTRUCTURA — SIN DATOS / SIN DROP TABLE / SIN TRUNCATE / SIN DELETE):
--   1. 26 tablas transversales compartidas (doc_*)
--   2. 39 tablas exclusivas DIITRA (inv_*)
--   3. 1 vista consolidada de calendario (v_inv_calendario_eventos)
--   4. 29 triggers de generacion automatica de UUID (8 doc_* + 21 inv_*)
--
-- NO modifica, borra ni altera ninguna tabla ni dato existente de SIGAFI.
-- Las semillas (INSERT) y registros RBAC se ejecutan por separado.
-- =============================================================================

USE sigafi_es;
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- =============================================================================
-- SECCION 1: TABLAS TRANSVERSALES COMPARTIDAS (doc_*) — 26 TABLAS
-- =============================================================================

CREATE TABLE IF NOT EXISTS doc_audit_admin (
    idAudit            INT AUTO_INCREMENT PRIMARY KEY,
    id_sistema         INT(11) NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    idUsuarioAdmin     INT NULL,
    idUsuarioAfectado  INT NULL,
    accion             VARCHAR(100) NOT NULL,
    modulo             VARCHAR(100),
    detalle            TEXT,
    ipOrigen           VARCHAR(45),
    userAgent          TEXT,
    valoresAnteriores  TEXT, -- Snapshot JSON del estado previo
    valoresNuevos      TEXT, -- Snapshot JSON del estado posterior
    fecha              TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_doc_audit_admin_sistema_fecha (id_sistema, fecha),
    CONSTRAINT fk_doc_audit_admin_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    FOREIGN KEY (idUsuarioAdmin) REFERENCES usuarios(idUsuario) ON DELETE SET NULL,
    FOREIGN KEY (idUsuarioAfectado) REFERENCES usuarios(idUsuario) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS doc_notificaciones (
    idNotificacion   INT          AUTO_INCREMENT PRIMARY KEY,
    id_sistema       INT(11)      NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    uuid             VARCHAR(36)  NOT NULL,
    entidad_tipo     VARCHAR(50)  NULL         COMMENT 'Tipo de entidad origen (PROYECTO, EXPEDIENTE, PEA, CONVOCATORIA)',
    entidad_id       VARCHAR(64)  NULL         COMMENT 'ID o UUID de la entidad origen',
    destinatario     INT(11)      NOT NULL,
    tipoDestinatario ENUM('Usuario','Profesor','Alumno') NOT NULL DEFAULT 'Usuario',
    categoria        VARCHAR(50)  NOT NULL DEFAULT 'SISTEMA',
    prioridad        VARCHAR(20)  NOT NULL DEFAULT 'NORMAL',
    titulo           VARCHAR(255) NOT NULL,
    mensaje          TEXT,
    urlAccion        VARCHAR(255) NULL,
    leido            TINYINT(1)   DEFAULT 0,
    fechaEnvio       TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
    fechaLectura     TIMESTAMP    NULL,
    version          INT          DEFAULT 1,
    UNIQUE KEY uq_notif_uuid (uuid),
    KEY idx_doc_notif_sistema_dest (id_sistema, destinatario, leido, fechaEnvio),
    KEY idx_doc_notif_entidad (id_sistema, entidad_tipo, entidad_id),
    CONSTRAINT fk_doc_notif_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    FOREIGN KEY (destinatario) REFERENCES usuarios(idUsuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='[SISTEMA] Notificaciones con prioridad y redirección (Deep Linking)';

CREATE TABLE IF NOT EXISTS doc_usuarios_metadata (
    idMetadata           INT          AUTO_INCREMENT PRIMARY KEY,
    uuid                 VARCHAR(36)     NOT NULL,
    idUsuario            INT(11)      NOT NULL UNIQUE,
    aceptoTerminosFirma  TINYINT(1)   DEFAULT 0 COMMENT 'Consentimiento explícito para el uso de la firma digital en memoria RAM',
    fechaConsentimientoFirma TIMESTAMP NULL,
    elegible             TINYINT(1)   NOT NULL DEFAULT 1 COMMENT 'Indica si la persona es elegible para comunicaciones y grupos operativos',
    configuracion        JSON         NULL,
    fechaRegistro        TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
    fechaUltimoAcceso    TIMESTAMP    NULL,
    version              INT          DEFAULT 1,
    UNIQUE KEY uq_usermeta_uuid (uuid),
    KEY idx_doc_usr_meta_elegible (elegible),
    FOREIGN KEY (idUsuario) REFERENCES usuarios(idUsuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='[SISTEMA] Metadatos de Usuario y Firma Electrónica';

CREATE TABLE IF NOT EXISTS doc_lopdp_auditoria_datos (
    idAuditoriaDatos     INT          AUTO_INCREMENT PRIMARY KEY,
    id_sistema           INT(11)      NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    uuid                 VARCHAR(36)  NOT NULL UNIQUE,
    idUsuarioActor       INT(11)      NULL COMMENT 'Usuario que accede al dato (ej. Administrador o Director)',
    idUsuarioAfectado    INT(11)      NOT NULL COMMENT 'El titular de los datos personales expuestos',
    tablaAfectada        VARCHAR(100) NOT NULL,
    columnaAfectada      VARCHAR(100) NULL COMMENT 'Columna sensible (ej: rutaFirmaP12, telefono)',
    operacion            ENUM('LECTURA', 'ESCRITURA', 'ELIMINACION', 'DESCARGA') NOT NULL,
    motivo               VARCHAR(255) NULL COMMENT 'Propósito legal o administrativo (ej: Validacion de Carga Horaria CACES)',
    ipDireccion          VARCHAR(45)  NULL,
    userAgent            VARCHAR(255) NULL,
    fechaAcceso          TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
    KEY idx_doc_lopdp_sistema_fecha (id_sistema, fechaAcceso),
    CONSTRAINT fk_doc_lopdp_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    FOREIGN KEY (idUsuarioActor) REFERENCES usuarios(idUsuario) ON DELETE SET NULL,
    FOREIGN KEY (idUsuarioAfectado) REFERENCES usuarios(idUsuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='[LOPDP] Registro inalterable de acceso a datos sensibles (Auditoría CACES)';

CREATE TABLE IF NOT EXISTS doc_config_general (
    id_sistema  INT(11)      NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    Clave       VARCHAR(100) NOT NULL,
    Valor       LONGTEXT     NOT NULL,
    Descripcion VARCHAR(255) NULL,
    PRIMARY KEY (id_sistema, Clave),
    CONSTRAINT fk_doc_config_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='[SISTEMA] Configuración general llave-valor';

CREATE TABLE IF NOT EXISTS doc_document_templates (
    id                      INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema              INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    code                    VARCHAR(100)  NOT NULL COMMENT 'Código único por sistema (ej: PEA_OFICIAL, PROTOCOLO_INVESTIGACION)',
    name                    VARCHAR(255)  NOT NULL,
    description             TEXT,
    html_content            LONGTEXT      NOT NULL,
    custom_css              TEXT,
    collaborative_fields_json TEXT          NULL COMMENT 'JSON con los campos que usan CoWork (ej: ["antecedentes", "justificacion"])',
    theme_config_json       LONGTEXT      NULL COMMENT 'JSON que define los Design Tokens de tematización (colores, márgenes, tipografías)',
    version                 INT           NOT NULL DEFAULT 1,
    regulatory_code         VARCHAR(100)  NULL COMMENT 'Código normativo oficial CACES/ISTPET',
    code_prefix             VARCHAR(20)   NULL COMMENT 'Prefijo de codificación institucional (ej. PROY, F-ISTPET)',
    category                INT           NOT NULL COMMENT 'Enum DocumentCategory',
    requires_lopdp          TINYINT(1)    NOT NULL DEFAULT 1,
    supports_blind_mode     TINYINT(1)    NOT NULL DEFAULT 0,
    requires_traceability   TINYINT(1)    NOT NULL DEFAULT 1,
    requires_signature      TINYINT(1)    NOT NULL DEFAULT 0,
    signature_type          VARCHAR(50)   NOT NULL DEFAULT 'DOSIER' COMMENT 'DOSIER, DIITRA, ECUADOR_P12, HIBRIDO',
    scope_type              VARCHAR(30)   NOT NULL DEFAULT 'ASIGNATURA' COMMENT 'Ámbito documental: ASIGNATURA, DOCENTE, CARRERA, INSTITUCIONAL',
    cardinality             VARCHAR(20)   NOT NULL DEFAULT 'SINGLE' COMMENT 'Cardinalidad por ámbito: SINGLE (1:1) o MULTIPLE (1:N)',
    workflow_config_json    LONGTEXT      NULL COMMENT 'Definición declarativa de etapas, transiciones y roles del workflow',
    signature_policy_json   LONGTEXT      NULL COMMENT 'Política declarativa de slots, orden y roles firmantes',
    inheritance_config_json LONGTEXT      NULL COMMENT 'Reglas declarativas de herencia de datos desde documento padre (ej. PEA -> Sílabo/Guía APE)',
    filename_pattern        VARCHAR(255)  NULL DEFAULT '{code}_{carrera}_{asignatura}_{periodo}' COMMENT 'Patrón de nomenclatura para el nombre de archivo y título del PDF',
    is_active               TINYINT(1)    NOT NULL DEFAULT 1,
    created_at              TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    updated_by              VARCHAR(100),
    UNIQUE KEY uq_doc_tpl_sistema_code (id_sistema, code),
    KEY idx_doc_tpl_regulatory_code (regulatory_code),
    KEY idx_doc_tpl_scope (id_sistema, scope_type, is_active),
    CONSTRAINT fk_doc_tpl_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS doc_document_template_versions (
    id                        INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema                INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema',
    template_id               INT           NOT NULL,
    template_code             VARCHAR(100)  NOT NULL,
    version                   INT           NOT NULL,
    html_content              LONGTEXT      NOT NULL,
    custom_css                LONGTEXT      NULL,
    collaborative_fields_json TEXT          NULL,
    theme_config_json         LONGTEXT      NULL,
    workflow_config_json      LONGTEXT      NULL,
    signature_policy_json     LONGTEXT      NULL,
    created_by                VARCHAR(100)  NULL,
    created_at                TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_doc_tpl_ver_code (id_sistema, template_code, version),
    KEY idx_doc_tpl_ver_template (template_id),
    CONSTRAINT fk_doc_tpl_ver_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    CONSTRAINT fk_doc_tpl_ver_template FOREIGN KEY (template_id) REFERENCES doc_document_templates(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Historial inmutable de versiones de plantillas para fidelidad forense de documentos históricos';

CREATE TABLE IF NOT EXISTS doc_documentos_instancias (
    id                      INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema              INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    uuid                    VARCHAR(36)   NOT NULL UNIQUE COMMENT 'UUID público de la instancia',
    template_code           VARCHAR(100)  NOT NULL,
    template_version        INT           NOT NULL,
    regulatory_code         VARCHAR(100)  NULL            COMMENT 'Snapshot inmutable del código normativo',
    entity_uuid             VARCHAR(36)   NOT NULL        COMMENT 'UUID de la entidad a la que pertenece (PEA, Expediente, Proyecto, etc)',
    entity_type             VARCHAR(50)   NOT NULL DEFAULT 'PEA' COMMENT 'Tipo de entidad (PEA, Expediente, Proyecto, etc)',
    id_expediente           INT(11)       NULL            COMMENT 'FK lógica a doc_expedientes_curriculares para instrumentos de asignatura',
    scope_type              VARCHAR(30)   NOT NULL DEFAULT 'ASIGNATURA' COMMENT 'Ámbito documental: ASIGNATURA, DOCENTE, CARRERA, INSTITUCIONAL',
    id_periodo              VARCHAR(20)   NULL            COMMENT 'Período académico SIGAFI indexado para consultas y analíticas',
    id_carrera              INT(11)       NULL            COMMENT 'Carrera SIGAFI indexada para filtros y cumplimiento CACES',
    id_asignatura           INT(11)       NULL            COMMENT 'Asignatura SIGAFI indexada (NULL en ámbito DOCENTE/CARRERA)',
    id_asignacion           INT(11)       NULL            COMMENT 'Asignación docente SIGAFI indexada',
    id_docente_propietario  VARCHAR(50)   NULL            COMMENT 'IdSigafi del docente o autoridad propietaria de la instancia',
    sequence_number         INT           NOT NULL DEFAULT 1 COMMENT 'Número secuencial en plantillas MULTIPLE (ej. Guía APE #1, #2...)',
    titulo_instancia        VARCHAR(255)  NULL            COMMENT 'Título descriptivo para el usuario',
    estado                  INT           NOT NULL DEFAULT 1 COMMENT '1=Draft, 2=Review, 3=Signed, 4=Archived, 5=Annulled',
    workflow_state          VARCHAR(40)   NOT NULL DEFAULT 'Borrador' COMMENT 'Estado granular de workflow (Borrador, EnRevision, Observado, Corregido, RevisadoCoord, RevisadoAcad, Aprobado)',
    content_version         INT           NOT NULL DEFAULT 1 COMMENT 'Versión de contenido de la instancia para trazabilidad de herencia',
    approved_at             DATETIME      NULL            COMMENT 'Fecha de aprobación/legalización definitiva',
    created_at              TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by              VARCHAR(100)  NOT NULL,
    final_pdf_path          VARCHAR(512)  NULL            COMMENT 'Ruta al PDF generado físicamente',
    file_hash               VARCHAR(100)  NULL            COMMENT 'Hash SHA-256 del PDF final',
    traceability_code       VARCHAR(100)  NULL            COMMENT 'Código impreso en el PDF para validación externa',
    data_snapshot_json      LONGTEXT      NULL            COMMENT 'Snapshot forense de los datos inyectados',
    template_config_snapshot_json LONGTEXT NULL           COMMENT 'Snapshot del JSON de bloques dinámicos en el momento de creación',
    metrics_json            LONGTEXT      NULL            COMMENT 'Resumen estandarizado de métricas numéricas para analíticas sin parsear todo el snapshot',
    is_file_purged          TINYINT(1)    NOT NULL DEFAULT 0 COMMENT 'Indica si el PDF físico fue eliminado para liberar espacio',
    purged_at               TIMESTAMP     NULL            COMMENT 'Fecha y hora de la depuración del archivo físico',
    purged_by               VARCHAR(100)  NULL            COMMENT 'Usuario o Job que ejecutó la depuración del archivo',
    INDEX idx_entity (entity_uuid),
    KEY idx_doc_inst_sistema_entity (id_sistema, entity_uuid),
    KEY idx_doc_inst_regulatory_code (regulatory_code),
    KEY idx_doc_inst_portafolio (id_sistema, id_periodo, id_carrera, template_code, workflow_state),
    KEY idx_doc_inst_expediente (id_expediente, template_code, sequence_number),
    KEY idx_doc_inst_docente (id_sistema, id_periodo, id_docente_propietario, template_code),
    KEY fk_doc_instancia_template (id_sistema, template_code),
    CONSTRAINT fk_doc_instancia_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    CONSTRAINT fk_doc_instancia_template FOREIGN KEY (id_sistema, template_code) REFERENCES doc_document_templates(id_sistema, code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS doc_documento_observaciones (
    idObservacion       INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema          INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema',
    uuid                VARCHAR(36)   NOT NULL UNIQUE,
    instance_uuid       VARCHAR(36)   NOT NULL COMMENT 'FK a doc_documentos_instancias.uuid',
    seccion             VARCHAR(120)  NOT NULL COMMENT 'Identificador de la sección observada',
    descripcion         TEXT          NOT NULL COMMENT 'Observación disciplinar o normativa emitida por el revisor',
    estado              VARCHAR(20)   NOT NULL DEFAULT 'Pendiente' COMMENT 'Pendiente, Subsanada, Aprobada',
    id_usuario_autor    INT(11)       NULL     COMMENT 'Usuario revisor que registró la observación',
    rol_autor           VARCHAR(50)   NULL     COMMENT 'Rol curricular desde el cual se emitió la observación',
    respuesta_docente   TEXT          NULL     COMMENT 'Justificación de subsanación registrada por el autor',
    fecha_creacion      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_subsanacion   DATETIME      NULL,
    KEY idx_doc_obs_instancia (id_sistema, instance_uuid, estado),
    CONSTRAINT fk_doc_obs_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    CONSTRAINT fk_doc_obs_instancia FOREIGN KEY (instance_uuid) REFERENCES doc_documentos_instancias(uuid) ON DELETE CASCADE,
    CONSTRAINT fk_doc_obs_autor FOREIGN KEY (id_usuario_autor) REFERENCES usuarios(idUsuario) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Observaciones disciplinarias y normativas agnósticas por instancia documental';

CREATE TABLE IF NOT EXISTS doc_documento_trazabilidad (
    idTrazabilidad          INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema              INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema',
    instance_uuid           VARCHAR(36)   NOT NULL COMMENT 'FK a doc_documentos_instancias.uuid',
    estado_anterior         VARCHAR(40)   NULL,
    estado_nuevo            VARCHAR(40)   NOT NULL,
    etapa_workflow          VARCHAR(60)   NULL     COMMENT 'Nombre de la etapa del workflow ejecutada',
    motivo                  TEXT          NULL,
    id_usuario              INT(11)       NULL,
    rol_usuario             VARCHAR(50)   NULL,
    hash_integridad_sha256  VARCHAR(64)   NULL,
    fecha_transicion        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_doc_traz_instancia (id_sistema, instance_uuid, fecha_transicion),
    CONSTRAINT fk_doc_traz_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    CONSTRAINT fk_doc_traz_instancia FOREIGN KEY (instance_uuid) REFERENCES doc_documentos_instancias(uuid) ON DELETE CASCADE,
    CONSTRAINT fk_doc_traz_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(idUsuario) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Historial inmutable de transiciones de estado para auditoría CACES de cualquier documento';

CREATE TABLE IF NOT EXISTS doc_documento_relaciones (
    idRelacion              INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema              INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema',
    source_instance_uuid    VARCHAR(36)   NOT NULL COMMENT 'Instancia origen/padre (ej. PEA_OFICIAL)',
    target_instance_uuid    VARCHAR(36)   NOT NULL COMMENT 'Instancia derivada/hija (ej. PLAN_ANALITICO o GUIA_APE)',
    relation_type           VARCHAR(30)   NOT NULL DEFAULT 'DERIVED_FROM' COMMENT 'DERIVED_FROM, ANNEX_OF, SUPERSEDES',
    source_content_version  INT           NOT NULL DEFAULT 1 COMMENT 'Versión de contenido del documento padre al momento de sincronizar',
    synced_at               TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at              TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_doc_rel_pair (id_sistema, source_instance_uuid, target_instance_uuid, relation_type),
    KEY idx_doc_rel_target (id_sistema, target_instance_uuid),
    CONSTRAINT fk_doc_rel_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    CONSTRAINT fk_doc_rel_source FOREIGN KEY (source_instance_uuid) REFERENCES doc_documentos_instancias(uuid) ON DELETE CASCADE,
    CONSTRAINT fk_doc_rel_target FOREIGN KEY (target_instance_uuid) REFERENCES doc_documentos_instancias(uuid) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Trazabilidad y herencia de datos entre instancias documentales (PEA -> Sílabo -> Guías APE)';

CREATE TABLE IF NOT EXISTS doc_documento_colaboradores (
    idColaborador       INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema          INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema',
    instance_uuid       VARCHAR(36)   NOT NULL COMMENT 'FK a doc_documentos_instancias.uuid',
    id_sigafi_docente   VARCHAR(50)   NOT NULL COMMENT 'Identificador SIGAFI del docente colaborador',
    rol_colaboracion    VARCHAR(30)   NOT NULL DEFAULT 'COAUTOR' COMMENT 'COAUTOR, REVISOR_INTERNO',
    estado_invitacion   VARCHAR(20)   NOT NULL DEFAULT 'Pendiente' COMMENT 'Pendiente, Aceptado, Rechazado, Revocado',
    invitado_por        INT(11)       NULL,
    fecha_invitacion    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_respuesta     DATETIME      NULL,
    UNIQUE KEY uq_doc_colab_inst_doc (id_sistema, instance_uuid, id_sigafi_docente),
    KEY idx_doc_colab_docente (id_sistema, id_sigafi_docente, estado_invitacion),
    CONSTRAINT fk_doc_colab_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    CONSTRAINT fk_doc_colab_instancia FOREIGN KEY (instance_uuid) REFERENCES doc_documentos_instancias(uuid) ON DELETE CASCADE,
    CONSTRAINT fk_doc_colab_invitado_por FOREIGN KEY (invitado_por) REFERENCES usuarios(idUsuario) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT='Co-redacción colegiada y control de acceso CoWork agnóstico por instancia documental';

CREATE TABLE IF NOT EXISTS doc_user_signature_profiles (
    idPerfil                INT           AUTO_INCREMENT PRIMARY KEY,
    uuid                    VARCHAR(36)   NOT NULL UNIQUE,
    idUsuario               INT(11)       NOT NULL UNIQUE,
    firma_imagen_b64        MEDIUMTEXT    NULL     COMMENT 'Data URI PNG en Base64 del trazo de firma (compartido DIITRA/DOSIER)',
    iniciales               VARCHAR(10)   NULL,
    cargo                   VARCHAR(200)  NULL     COMMENT 'Cargo institucional para estampar',
    departamento            VARCHAR(200)  NULL     COMMENT 'Departamento o área del firmante',
    tipo_sello              VARCHAR(30)   NOT NULL DEFAULT 'completo' COMMENT 'Estilo del sello: completo o solo_firma',
    es_configurado          TINYINT(1)    NOT NULL DEFAULT 0,
    creado_en               TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (idUsuario) REFERENCES usuarios(idUsuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='[FIRMA] Perfiles de firma institucional por usuario';

CREATE TABLE IF NOT EXISTS doc_documentos_firmas (
    idFirma                 INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema              INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    uuid                    VARCHAR(36)   NOT NULL UNIQUE COMMENT 'UUID público del registro de firma',
    documento_uuid          VARCHAR(36)   NOT NULL,
    firmante_id             VARCHAR(100)  NOT NULL COMMENT 'ID o Email del firmante (ej. c.c. o correo)',
    firmante_rol            VARCHAR(50)   NOT NULL COMMENT 'Rol del firmante en el documento (ej. Director, Autor)',
    fecha_firma             TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    tipo_firma              VARCHAR(30)   NOT NULL DEFAULT 'INSTITUCIONAL' COMMENT 'Tipo de firma aplicada (FirmaEC, DIITRA, DOSIER, INSTITUCIONAL)',
    firma_code              VARCHAR(50)   NULL UNIQUE COMMENT 'Código legible para verificación (ej: DFRM-2026-A1B2C3)',
    hmac_hash               VARCHAR(128)  NULL COMMENT 'Prueba criptográfica de autenticidad HMAC-SHA256',
    doc_hash                VARCHAR(64)   NULL COMMENT 'SHA-256 del PDF en el momento exacto de la firma',
    ip_address              VARCHAR(45)   NULL COMMENT 'IP de auditoría forense',
    user_agent              TEXT          NULL COMMENT 'Navegador de auditoría forense',
    firma_metadata          TEXT          NULL COMMENT 'Datos extraídos del certificado PAdES .p12 o JSON de la firma institucional',
    archivo_pdf_firmado     VARCHAR(512)  NULL COMMENT 'Ruta relativa al documento final firmado, o NULL si es firma digital sobre hash de datos curriculares',
    es_valida               TINYINT(1)    NOT NULL DEFAULT 1,
    revocada_en             TIMESTAMP     NULL,
    motivo_revocacion       TEXT          NULL,
    INDEX idx_doc_firma (documento_uuid),
    KEY idx_doc_firma_sistema_doc (id_sistema, documento_uuid),
    CONSTRAINT fk_doc_firma_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Motor Transversal de Firmas Digitales (Ley 67 Ecuador — Proyectos, PEA, Sílabos)';

CREATE TABLE IF NOT EXISTS doc_document_audit (
    id                      INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema              INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    traceability_code       VARCHAR(100)  NOT NULL UNIQUE,
    template_code           VARCHAR(100)  NOT NULL,
    template_version        INT           NOT NULL,
    project_uuid            VARCHAR(36)   NULL,
    entity_uuid             VARCHAR(36)   NULL COMMENT 'UUID de la entidad origen (Proyecto, Informe, etc)',
    generated_by            VARCHAR(255)  NOT NULL,
    generated_at            TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    was_blind_mode          TINYINT(1)    NOT NULL DEFAULT 0,
    file_name               VARCHAR(255)  NOT NULL,
    file_hash               VARCHAR(100)  NULL COMMENT 'Hash SHA-256 para verificación de integridad',
    data_snapshot_json      LONGTEXT      NULL COMMENT 'Snapshot forense de los datos inyectados (Resiliencia CACES 2026)',
    INDEX idx_entity (entity_uuid),
    KEY idx_doc_audit_sistema_entity (id_sistema, entity_uuid),
    INDEX idx_trace (traceability_code),
    CONSTRAINT fk_doc_audit_doc_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS doc_cowork_documentos (
    idDocumento       INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema        INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    uuid              VARCHAR(100)  NOT NULL UNIQUE COMMENT 'UUID público del documento (puede incluir sufijo de sección: {uuid}_{CAMPO})',
    entidadTipo       VARCHAR(50)   NOT NULL DEFAULT 'PEA',
    entidadUuid       VARCHAR(100)  NOT NULL        COMMENT 'UUID de la entidad a la que pertenece este documento',
    campoNombre       VARCHAR(100)  NOT NULL        COMMENT 'Campo específico del formulario: antecedentes, metodologia, etc.',
    yjsState          LONGBLOB      NULL            COMMENT 'Snapshot binario del Yjs Doc (Base64). NULL si nunca fue editado.',
    contentHtml       LONGTEXT      NULL            COMMENT 'Snapshot en HTML para el motor de PDFs',
    contentJson       LONGTEXT      NULL            COMMENT 'Snapshot en JSON para el motor de búsqueda/IA',
    version           INT           NOT NULL DEFAULT 0 COMMENT 'Contador de actualizaciones para detectar conflictos',
    creadoEn          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizadoEn     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_entidad_campo (id_sistema, entidadUuid(64), campoNombre(100)),
    CONSTRAINT fk_doc_cowork_doc_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='CoWork Institucional — Estado persistente de documentos colaborativos Yjs';

CREATE TABLE IF NOT EXISTS doc_cowork_sesiones (
    idSesion          INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema        INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    documentoUuid     VARCHAR(100)  NOT NULL        COMMENT 'UUID del documento en doc_cowork_documentos',
    usuarioUuid       VARCHAR(36)   NOT NULL        COMMENT 'UUID del usuario',
    nombreUsuario     VARCHAR(255)  NOT NULL        COMMENT 'Nombre completo del colaborador (snapshot para auditoría)',
    rolUsuario        VARCHAR(100)  NOT NULL        COMMENT 'Rol en el momento de la sesión (Investigador, Director, etc.)',
    signalrConId      VARCHAR(255)  NULL            COMMENT 'ID de conexión SignalR (para debug)',
    seccionNombre     VARCHAR(100)  NULL            COMMENT 'Nombre de la sección visitada (NULL para sesión base)',
    accion            VARCHAR(255)  NULL            COMMENT 'Acción realizada (NULL para sesión base)',
    conectadoEn       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    desconectadoEn    TIMESTAMP     NULL            COMMENT 'NULL si la sesión sigue activa',
    INDEX idx_documento (documentoUuid),
    INDEX idx_usuario   (usuarioUuid),
    KEY idx_doc_cowork_ses_sistema_doc (id_sistema, documentoUuid),
    CONSTRAINT fk_doc_cowork_ses_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='CoWork Institucional — Auditoría LOPDP de acceso a documentos colaborativos';

CREATE TABLE IF NOT EXISTS doc_cowork_updates (
    idUpdate          INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema        INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    documentoUuid     VARCHAR(100)  NOT NULL,
    updateData        LONGBLOB      NOT NULL COMMENT 'Delta binario generado por Yjs',
    creadoEn          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_doc_upd (documentoUuid),
    KEY idx_doc_cowork_upd_sistema_doc (id_sistema, documentoUuid),
    CONSTRAINT fk_doc_cowork_upd_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='CoWork Institucional — Historial de cambios para sincronización en tiempo real';

CREATE TABLE IF NOT EXISTS doc_documentos_secciones_metadata (
    idMetadata          INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema          INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    instanceUuid        VARCHAR(100)  NOT NULL COMMENT 'UUID de la instancia del documento',
    sectionName         VARCHAR(100)  NOT NULL COMMENT 'Nombre de la sección (ej: resumen, metodologia)',
    status              VARCHAR(50)   NOT NULL DEFAULT 'Borrador' COMMENT 'Borrador, Revisión, Aprobado',
    lastUserUuid        VARCHAR(36)   NULL,
    lastUserName        VARCHAR(255)  NULL,
    actualizadoEn       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE INDEX idx_instance_section (instanceUuid(64), sectionName(100)),
    KEY idx_doc_sec_meta_sistema_inst (id_sistema, instanceUuid),
    CONSTRAINT fk_doc_sec_meta_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Gestión de estados por sección para coordinación Team Pulse';

CREATE TABLE IF NOT EXISTS doc_collaboration_comments (
    idComment           INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema          INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    instanceUuid        VARCHAR(100)  NOT NULL,
    userUuid            VARCHAR(36)   NOT NULL,
    userName            VARCHAR(255)  NOT NULL,
    content             TEXT          NOT NULL,
    parentId            INT           NULL COMMENT 'Para hilos de conversación',
    lecturas            JSON          NULL COMMENT 'Registro de confirmaciones de lectura en tiempo real (visto)',
    creadoEn            TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_instance (instanceUuid),
    KEY idx_doc_collab_sistema_inst (id_sistema, instanceUuid),
    CONSTRAINT fk_doc_collab_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    CONSTRAINT fk_doc_comment_parent FOREIGN KEY (parentId) REFERENCES doc_collaboration_comments(idComment) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Hilos de discusión real-time dentro de los documentos';

CREATE TABLE IF NOT EXISTS doc_email_templates (
    idEmailTemplate INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema      INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    uuid            VARCHAR(36)   NOT NULL UNIQUE,
    codigo          VARCHAR(100)  NOT NULL COMMENT 'Código único del template por sistema',
    nombre          VARCHAR(255)  NOT NULL,
    categoria       VARCHAR(100)  NULL DEFAULT 'GENERAL' COMMENT 'Categoría funcional de correo (ej. GENERAL, CARRERA, EVALUACION, RECORDATORIO)',
    idCarrera       INT(11)       NULL COMMENT 'Carrera asociada si la plantilla pertenece a una carrera específica',
    descripcion     TEXT          NULL,
    asunto          VARCHAR(255)  NOT NULL,
    cuerpoHtml      LONGTEXT      NOT NULL,
    activo          TINYINT(1)    NOT NULL DEFAULT 1,
    fechaCreado     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fechaActualizado TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_doc_email_tpl_sistema_codigo (id_sistema, codigo),
    KEY idx_doc_email_tpl_cat_carrera (id_sistema, categoria, idCarrera),
    CONSTRAINT fk_doc_email_tpl_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    CONSTRAINT fk_doc_email_tpl_carrera FOREIGN KEY (idCarrera) REFERENCES carreras(idCarrera) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS doc_email_grupos (
    idGrupo          INT          AUTO_INCREMENT PRIMARY KEY,
    id_sistema       INT(11)      NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    uuid             VARCHAR(36)  NOT NULL UNIQUE,
    nombre           VARCHAR(150) NOT NULL,
    descripcion      VARCHAR(500) NULL,
    idCarrera        INT(11)      NULL COMMENT 'Carrera asociada al grupo si aplica',
    soloElegibles    TINYINT(1)   NOT NULL DEFAULT 0 COMMENT 'Si es 1, al enviar solo incluye miembros marcados como elegibles',
    miembrosJson     JSON         NULL COMMENT 'Lista JSON de idUsuario miembros del grupo (ej. [101, 102])',
    activo           TINYINT(1)   NOT NULL DEFAULT 1,
    creadoPor        INT(11)      NULL,
    fechaCreado      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fechaActualizado TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_doc_email_grp_sistema_carrera (id_sistema, idCarrera, activo),
    CONSTRAINT fk_doc_email_grp_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    CONSTRAINT fk_doc_email_grp_carrera FOREIGN KEY (idCarrera) REFERENCES carreras(idCarrera) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Grupos personalizados multi-sistema de personas para segmentación y envíos';

CREATE TABLE IF NOT EXISTS doc_email_historial (
    idEmailHistorial INT          AUTO_INCREMENT PRIMARY KEY,
    id_sistema       INT(11)      NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    uuid             VARCHAR(36)  NOT NULL UNIQUE,
    destinatario     VARCHAR(255) NOT NULL COMMENT 'Correo electrónico destino',
    idUsuarioDestinatario INT(11) NULL COMMENT 'Vínculo al usuario en la tabla usuarios si aplica',
    asunto           VARCHAR(255) NOT NULL,
    cuerpo           LONGTEXT     NOT NULL,
    estado           ENUM('Pendiente', 'Enviado', 'Fallido', 'Rebotado') NOT NULL DEFAULT 'Pendiente',
    errorMensaje     TEXT         NULL,
    fechaEnvio       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    adjuntosJson     JSON         NULL COMMENT 'JSON array con metadatos de archivos adjuntos',
    metadataJson     JSON         NULL COMMENT 'JSON con metadatos del sistema (proyecto_uuid, etc)',
    KEY idx_doc_email_hist_sistema_estado (id_sistema, estado, fechaEnvio),
    CONSTRAINT fk_doc_email_hist_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    FOREIGN KEY (idUsuarioDestinatario) REFERENCES usuarios(idUsuario) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS doc_calendario_eventos_normativos (
    idEvento          INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema        INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    uuid              VARCHAR(36)   NOT NULL UNIQUE,
    titulo            VARCHAR(255)  NOT NULL  COMMENT 'Nombre visible del evento (ej: Plazo subida SIIES)',
    descripcion       TEXT          NULL      COMMENT 'Detalle informativo para el usuario',
    -- Tipo de evento flexible: Normativo, Academico, Institucional, Feriado, Personal, Reunion, etc.
    tipoEvento        VARCHAR(50)   NOT NULL DEFAULT 'Normativo',
    -- Fechas del evento
    fechaInicio       DATE          NULL,
    fechaFin          DATE          NULL      COMMENT 'NULL si es evento de un solo día',
    esTodoElDia       TINYINT(1)    NOT NULL DEFAULT 1,
    -- RECURRENCIA ANUAL
    recurrenciaAnual  TINYINT(1)    NOT NULL DEFAULT 0 COMMENT '1 = el evento se repite cada año en la misma fecha',
    recurrenciaHasta  DATE          NULL     COMMENT 'Año hasta el que se repite (NULL = indefinidamente)',
    -- Visibilidad y Privacidad (Organización Profesional)
    rolesVisibles     VARCHAR(255)  NULL      COMMENT 'Roles que pueden ver este evento. NULL = todos.',
    idCarrera         INT(11)       NULL      COMMENT 'NULL = institucional/personal, valor = compartido para toda esa carrera',
    idEventoPadre     INT           NULL      COMMENT 'FK recursiva a evento superior para planificación en cascada (Coord. Académica -> Coord. Carrera -> Docentes)',
    idPeriodo         VARCHAR(50)   NULL      COMMENT 'Código de período académico (ej: ABR2026) cuando aplica',
    codigoPlantilla   VARCHAR(100)  NULL      COMMENT 'Código opcional de doc_document_templates (ej: PEA_OFICIAL, PLAN_ANALITICO); NULL si es actividad general',
    alcance           VARCHAR(20)   NOT NULL DEFAULT 'INSTITUTO' COMMENT 'INSTITUTO | COORDINACION | CARRERA | DOCENTE',
    destinatariosJson JSON          NULL      COMMENT 'Destinatarios granulares (carreras o docentes) en formato JSON para planificación en cascada',
    esPrivado         TINYINT(1)    NOT NULL DEFAULT 1  COMMENT '1 = privado del creador, 0 = visible/compartido para otros',
    prioridad         VARCHAR(15)   NOT NULL DEFAULT 'Media' COMMENT 'Baja, Media, Alta',
    estado            VARCHAR(20)   NOT NULL DEFAULT 'Pendiente' COMMENT 'Pendiente, EnProgreso, Completado, Cancelado',
    -- Referencia a módulo del sistema
    moduloOrigen      VARCHAR(50)   NULL      COMMENT 'Módulo al que aplica: CONVOCATORIAS, PROYECTOS, SIIES, PERSONAL, etc.',
    urlAccion         VARCHAR(255)  NULL      COMMENT 'Ruta interna del sistema (ej: /convocatorias)',
    colorHex          VARCHAR(7)    NULL DEFAULT '#6B7280' COMMENT 'Color personalizado del evento en el calendario',
    -- ALERTAS AUTOMÁTICAS por email
    alertaDias        INT           NULL DEFAULT 7 COMMENT 'Días antes del evento para enviar alerta. NULL = sin alerta.',
    -- Trazabilidad
    activo            TINYINT(1)    NOT NULL DEFAULT 1,
    creadoPor         INT(11)       NULL,
    fechaRegistro     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fechaModificacion TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    -- Notas adhesivas / Bandeja Inbox personal (compartido Dosier/DIITRA)
    notaDetalle       TEXT          NULL      COMMENT 'Contenido libre para notas adhesivas del usuario (Inbox)',
    ordenBandeja      INT           NULL      COMMENT 'Orden personalizado de la nota en la bandeja Inbox',
    KEY idx_doc_cal_norm_sistema_fechas (id_sistema, fechaInicio, fechaFin),
    CONSTRAINT fk_doc_cal_norm_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    CONSTRAINT fk_doc_cal_norm_padre FOREIGN KEY (idEventoPadre) REFERENCES doc_calendario_eventos_normativos(idEvento) ON DELETE SET NULL,
    FOREIGN KEY (creadoPor) REFERENCES usuarios(idUsuario) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT 'Hitos normativos y académicos editables por el Admin sin redespliegue';

CREATE TABLE IF NOT EXISTS doc_calendario_alertas_enviadas (
    idAlerta          INT           AUTO_INCREMENT PRIMARY KEY,
    id_sistema        INT(11)       NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    -- Referencia al evento origen (normativo o dinámico)
    idEventoCalendario VARCHAR(50)  NOT NULL COMMENT 'ID compuesto del evento (ej: NORM-3, INF-12, PROY-FIN-5)',
    idUsuario         INT(11)       NOT NULL COMMENT 'Usuario al que se envió la alerta',
    fechaEvento       DATE          NOT NULL COMMENT 'Fecha del evento para el que se alertó',
    fechaEnvio        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_alerta (id_sistema, idEventoCalendario, idUsuario, fechaEvento),
    CONSTRAINT fk_doc_cal_alerta_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    FOREIGN KEY (idUsuario) REFERENCES usuarios(idUsuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COMMENT 'Trazabilidad del cron de alertas — evita correos duplicados';

CREATE TABLE IF NOT EXISTS doc_feedback_reportes (
    idFeedback            INT(11) NOT NULL AUTO_INCREMENT,
    id_sistema            INT(11) NOT NULL DEFAULT 9 COMMENT 'FK a rbac_sistema (9=dosier, 10=diitra)',
    uuid                  VARCHAR(36) NOT NULL,
    idUsuario             INT(11) DEFAULT NULL,
    cedula                VARCHAR(20) DEFAULT NULL,
    nombreUsuario         VARCHAR(255) NOT NULL,
    rolUsuario            VARCHAR(50) NOT NULL,
    tipo                  VARCHAR(30) NOT NULL DEFAULT 'SUGERENCIA', -- SUGERENCIA | ERROR | DUDA
    titulo                VARCHAR(200) NOT NULL,
    descripcion           TEXT NOT NULL,
    rutaOrigen            VARCHAR(255) DEFAULT NULL,
    archivosAdjuntosJson  JSON DEFAULT NULL,
    conversacionJson      JSON DEFAULT NULL,
    estado                VARCHAR(30) NOT NULL DEFAULT 'PENDIENTE', -- PENDIENTE | EN_REVISION | ATENDIDO | DESCARTADO
    observacionAdmin      TEXT DEFAULT NULL,
    fechaCreacion         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fechaActualizacion    TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (idFeedback),
    UNIQUE KEY uq_doc_feedback_uuid (uuid),
    KEY idx_doc_feedback_usuario (idUsuario),
    KEY idx_doc_feedback_tipo (tipo),
    KEY idx_doc_feedback_estado (estado),
    KEY idx_doc_feedback_sistema_estado (id_sistema, estado),
    CONSTRAINT fk_doc_feedback_sistema FOREIGN KEY (id_sistema) REFERENCES rbac_sistema(idSistema),
    CONSTRAINT fk_doc_feedback_usuario FOREIGN KEY (idUsuario) REFERENCES usuarios(idUsuario) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='[SISTEMA] Buzón de Incidencias, Reportes y Sugerencias';

-- =============================================================================
-- SECCION 2: TABLAS EXCLUSIVAS DIITRA (inv_*) — 39 TABLAS
-- =============================================================================

CREATE TABLE IF NOT EXISTS inv_lineas_investigacion (
    idLinea              INT          AUTO_INCREMENT PRIMARY KEY,
    uuid                 VARCHAR(36)     NOT NULL UNIQUE,
    codigoLinea          VARCHAR(30)  NOT NULL UNIQUE,
    nombreLinea          VARCHAR(255) NOT NULL,
    descripcion          TEXT,
    activo               TINYINT(1)   DEFAULT 1,
    fechaRegistro        TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_programas (
    idPrograma    INT          AUTO_INCREMENT PRIMARY KEY,
    uuid          VARCHAR(36)     NOT NULL UNIQUE,
    nombre        VARCHAR(255) NOT NULL,
    activo        TINYINT(1)   DEFAULT 1,
    fechaRegistro TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_dominios (
    idDominio     INT          AUTO_INCREMENT PRIMARY KEY,
    uuid          VARCHAR(36)     NOT NULL UNIQUE,
    nombre        VARCHAR(255) NOT NULL,
    activo        TINYINT(1)   DEFAULT 1,
    fechaRegistro TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_sublineas (
    idSublinea    INT          AUTO_INCREMENT PRIMARY KEY,
    uuid          VARCHAR(36)     NOT NULL UNIQUE,
    idLinea       INT          NOT NULL,
    nombre        VARCHAR(255) NOT NULL,
    activo        TINYINT(1)   DEFAULT 1,
    FOREIGN KEY (idLinea) REFERENCES inv_lineas_investigacion(idLinea) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_tipos_investigacion (
    idTipo        INT          AUTO_INCREMENT PRIMARY KEY,
    uuid          VARCHAR(36)     NOT NULL UNIQUE,
    nombre        VARCHAR(100) NOT NULL,
    idTipoPadre   INT          NULL,
    activo        TINYINT(1)   DEFAULT 1,
    FOREIGN KEY (idTipoPadre) REFERENCES inv_tipos_investigacion(idTipo) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Catálogo SENESCYT: Básica, Aplicada, Experimental';

CREATE TABLE IF NOT EXISTS inv_cat_tipo_producto (
    idTipoProducto   INT          AUTO_INCREMENT PRIMARY KEY,
    uuid             VARCHAR(36)     NOT NULL UNIQUE,
    nombre           VARCHAR(100) NOT NULL,
    categoria        ENUM('Académico', 'Tecnológico', 'Innovación', 'Transferencia') NOT NULL,
    requiereRegistro TINYINT(1)   DEFAULT 0 COMMENT 'Si requiere SENADI / SENESCYT',
    activo           TINYINT(1)   DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_cat_tipo_evidencia (
    idTipoEvidencia  INT          AUTO_INCREMENT PRIMARY KEY,
    uuid             VARCHAR(36)     NOT NULL UNIQUE,
    nombre           VARCHAR(100) NOT NULL,
    descripcion      VARCHAR(255),
    extensiones      VARCHAR(50)  DEFAULT 'pdf,jpg,png,zip',
    activo           TINYINT(1)   DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_cat_roles (
    id_rol         INT AUTO_INCREMENT PRIMARY KEY,
    uuid           VARCHAR(36) NOT NULL UNIQUE,
    codigo         VARCHAR(50) NOT NULL UNIQUE,
    nombre         VARCHAR(100) NOT NULL,
    ambito         ENUM('PROYECTO', 'GRUPO', 'AMBOS') NOT NULL DEFAULT 'AMBOS',
    tipo_persona   ENUM('DOCENTE', 'ESTUDIANTE', 'ADMINISTRATIVO', 'EXTERNO', 'TODOS') NOT NULL DEFAULT 'TODOS',
    descripcion    VARCHAR(255) NULL,
    es_director    TINYINT(1) NOT NULL DEFAULT 0,
    activo         TINYINT(1) NOT NULL DEFAULT 1,
    orden          INT NOT NULL DEFAULT 0,
    fecha_registro DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Catálogo normalizado de roles para equipos de proyecto y grupos de investigación';

CREATE TABLE IF NOT EXISTS inv_entidades_externas (
    idEntidad        INT          AUTO_INCREMENT PRIMARY KEY,
    uuid             VARCHAR(36)     NOT NULL UNIQUE,
    ruc              VARCHAR(13)  UNIQUE,
    razonSocial      VARCHAR(255) NOT NULL,
    tipo             ENUM('Pública', 'Privada', 'ONG', 'Académica') DEFAULT 'Privada',
    sector           VARCHAR(100) COMMENT 'Ej: Software, Manufactura, Agrícola',
    contactoNombre   VARCHAR(150),
    contactoEmail    VARCHAR(150),
    activo           TINYINT(1)   DEFAULT 1,
    fechaRegistro    TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_grupos_investigacion (
    idGrupo              INT          AUTO_INCREMENT PRIMARY KEY,
    uuid                 VARCHAR(36)     NOT NULL UNIQUE,
    nombre               VARCHAR(255) NOT NULL,
    siglas               VARCHAR(50),
    tipoGrupo            ENUM('Investigación', 'Semillero') NOT NULL DEFAULT 'Investigación',
    idDominio            INT          NULL,
    idCoordinador        INT(11) NULL,
    objetivoGeneral      TEXT,
    mision               TEXT,
    vision               TEXT,
    resolucionAprobacion VARCHAR(100),
    fechaCreacion        DATE,
    categoriaConsolidacion VARCHAR(50) DEFAULT 'En Formación' COMMENT 'En Formación, Consolidado',
    estado               VARCHAR(20)  DEFAULT 'Aprobado',
    activo               TINYINT(1)   DEFAULT 1,
    eliminado            TINYINT(1)   DEFAULT 0,
    fechaEliminacion     TIMESTAMP    NULL,
    eliminadoPorUsuarioId INT(11)     NULL,
    fechaRegistro        TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
    linkWhatsapp         VARCHAR(255) NULL,
    telefonoCoordinador  VARCHAR(20)  NULL,
    fotoUrl              VARCHAR(500) NULL,
    FOREIGN KEY (idCoordinador) REFERENCES usuarios(idUsuario) ON DELETE SET NULL,
    FOREIGN KEY (idDominio)     REFERENCES inv_dominios(idDominio) ON DELETE SET NULL,
    FOREIGN KEY (eliminadoPorUsuarioId) REFERENCES usuarios(idUsuario) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_pnd_objetivos (
    idObjetivoPnd   INT          AUTO_INCREMENT PRIMARY KEY,
    uuid            VARCHAR(36)     NOT NULL UNIQUE,
    codigo          VARCHAR(20)  NOT NULL UNIQUE,
    nombre          VARCHAR(255) NOT NULL,
    descripcion     TEXT,
    activo          TINYINT(1)   DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Catálogo del Plan Nacional de Desarrollo (SENESCYT)';

CREATE TABLE IF NOT EXISTS inv_grupos_lineas (
    idGrupo INT NOT NULL,
    idLinea INT NOT NULL,
    PRIMARY KEY (idGrupo, idLinea),
    FOREIGN KEY (idGrupo) REFERENCES inv_grupos_investigacion(idGrupo) ON DELETE CASCADE,
    FOREIGN KEY (idLinea) REFERENCES inv_lineas_investigacion(idLinea) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_grupos_carreras (
    idGrupo   INT NOT NULL,
    idCarrera INT(11) NOT NULL,
    PRIMARY KEY (idGrupo, idCarrera),
    FOREIGN KEY (idGrupo)   REFERENCES inv_grupos_investigacion(idGrupo) ON DELETE CASCADE,
    FOREIGN KEY (idCarrera) REFERENCES carreras(idCarrera)              ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Vinculación de grupos con programas académicos';

CREATE TABLE IF NOT EXISTS inv_grupos_miembros (
    idGrupoMiembro INT          AUTO_INCREMENT PRIMARY KEY,
    idGrupo        INT          NOT NULL,
    idUsuario      INT(11)      NOT NULL,
    rol            VARCHAR(100) COMMENT 'Director de Proyecto, Co-Investigador, Semillerista',
    activo         TINYINT(1)   DEFAULT 1,
    fechaInicio    DATE,
    fechaFin       DATE,
    motivoSalida   VARCHAR(255) NULL,
    telefonoContacto VARCHAR(20)  NULL,
    FOREIGN KEY (idGrupo)    REFERENCES inv_grupos_investigacion(idGrupo) ON DELETE CASCADE,
    FOREIGN KEY (idUsuario)  REFERENCES usuarios(idUsuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_tipos_convocatoria (
    idTipoConvocatoria INT AUTO_INCREMENT PRIMARY KEY,
    nombre             VARCHAR(100) NOT NULL,
    descripcion        VARCHAR(255)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_rubricas (
    idRubrica      INT          AUTO_INCREMENT PRIMARY KEY,
    nombre         VARCHAR(255) NOT NULL,
    descripcion    TEXT,
    version        VARCHAR(20)  DEFAULT '1.0',
    activo         TINYINT(1)   DEFAULT 1,
    fechaRegistro  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
    criterios_json JSON         NULL COMMENT 'Criterios dinámicos de evaluación (IdCriterio, Nombre, Descripcion, PesoPorcentaje, Orden)'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_convocatorias (
    idConvocatoria     INT           AUTO_INCREMENT PRIMARY KEY,
    uuid               VARCHAR(36)      NOT NULL UNIQUE,
    codigoConvocatoria VARCHAR(30)   NOT NULL UNIQUE,
    titulo             VARCHAR(255)  NOT NULL,
    idPeriodo          CHAR(7) CHARACTER SET latin1 NOT NULL,
    fechaApertura      DATE          NOT NULL,
    fechaCierre        DATE          NOT NULL,
    anio               VARCHAR(50)   NOT NULL,
    descripcion        TEXT,
    urlBases           VARCHAR(512),
    requisitosMinimos  TEXT,
    idTipoConvocatoria INT           NULL,
    estado             ENUM('Borrador','Abierta','Cerrada','Anulada') DEFAULT 'Borrador',
    eliminado             TINYINT(1)    DEFAULT 0,
    fechaEliminacion      TIMESTAMP     NULL,
    eliminadoPorUsuarioId INT(11)       NULL,
    idRubrica          INT           NULL,
    FOREIGN KEY (idPeriodo) REFERENCES periodos(idPeriodo),
    FOREIGN KEY (idTipoConvocatoria) REFERENCES inv_tipos_convocatoria(idTipoConvocatoria),
    FOREIGN KEY (eliminadoPorUsuarioId) REFERENCES usuarios(idUsuario) ON DELETE SET NULL,
    FOREIGN KEY (idRubrica) REFERENCES inv_rubricas(idRubrica) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_convocatoria_tipos (
    idConvocatoria     INT NOT NULL,
    idTipoConvocatoria INT NOT NULL,
    PRIMARY KEY (idConvocatoria, idTipoConvocatoria),
    INDEX idx_conv_tipos_tipo (idTipoConvocatoria),
    FOREIGN KEY (idConvocatoria) REFERENCES inv_convocatorias(idConvocatoria) ON DELETE CASCADE,
    FOREIGN KEY (idTipoConvocatoria) REFERENCES inv_tipos_convocatoria(idTipoConvocatoria) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_proyectos (
    idProyecto            INT           AUTO_INCREMENT PRIMARY KEY,
    uuid                  VARCHAR(36)      NOT NULL UNIQUE,
    idConvocatoria        INT,
    codigoInstitucional   VARCHAR(50)   UNIQUE,
    titulo                VARCHAR(500)  NOT NULL,
    -- Nota: Los textos descriptivos (antecedentes, justificacion, marcoTeorico, metodologia,
    -- metodoEvaluacion) viven exclusivamente en metadataCacesJson y en el snapshot del
    -- documento colaborativo (inv_documentos_instancias). No se duplican aquí.
    idSublinea            INT           NULL,
    idPrograma            INT           NULL,
    idGrupo               INT           NULL,
    tieneGrupo            TINYINT(1)    DEFAULT 0,
    modalidadEquipo       VARCHAR(20)   NOT NULL DEFAULT 'EQUIPO' COMMENT 'Conformación del equipo: INDIVIDUAL, EQUIPO o GRUPO',
    idTipo                INT           NULL,
    fechaPresentacion     DATE          NULL,
    fechaInicio           DATE,
    fechaFin              DATE,
    tiempoEjecucion       VARCHAR(100),
    -- ADAPTABILIDAD CACES: VARCHAR en lugar de ENUM.
    -- Agregar nuevos estados solo requiere insertar en inv_config_workflow,
    -- NO requiere alterar esta tabla ni redesplegar el backend.
    modalidad             VARCHAR(30)   NOT NULL DEFAULT 'INVESTIGACION' COMMENT 'Modalidad del proceso: INVESTIGACION o INNOVACION',
    estado                VARCHAR(50)   NOT NULL DEFAULT 'Borrador' COMMENT 'Estado del ciclo de vida. Valores válidos definidos en inv_config_workflow.',
    disponibleAdopcion    TINYINT(1)    DEFAULT 0 COMMENT 'Indica si el proyecto inconcluso esta disponible para adopcion por otros profesores',
    puntajeEvaluacion     DECIMAL(5,2)  NULL,
    valorEjecucion        DECIMAL(12,2) DEFAULT 0.00,
    presupuesto_estimado  DECIMAL(12,2) DEFAULT 0.00 COMMENT 'Presupuesto inicial estimado ingresado en la prepropuesta',
    idObjetivoPnd         INT           NULL COMMENT 'Vínculo con el Plan Nacional de Desarrollo',
    activo                TINYINT(1)    DEFAULT 1,
    eliminado             TINYINT(1)    DEFAULT 0,
    fechaEliminacion      TIMESTAMP     NULL,
    eliminadoPorUsuarioId INT(11)       NULL,
    fechaRegistro         TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
    fechaModificacion     TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    -- NÚCLEO DE INNOVACIÓN Y VINCULACIÓN PRODUCTIVA
    idEntidadAliada      INT           NULL COMMENT 'Empresa o Institución Co-ejecutora',
    trlInicial           TINYINT       NULL DEFAULT NULL COMMENT 'Technology Readiness Level Inicial (1-9)',
    trlActual            TINYINT       NULL DEFAULT NULL COMMENT 'Technology Readiness Level Actual (1-9)',
    trlMeta              TINYINT       NULL DEFAULT NULL COMMENT 'Technology Readiness Level Meta (1-9)',
    autoExtendDeadlines  TINYINT(1)    DEFAULT 0,
    autoExtendDays       INT           DEFAULT 7,

    -- GESTIÓN Y CONTROL DE PLAZOS INSTITUCIONALES (DEADLINES)
    fechaLimiteSubsanacion      DATE          NULL COMMENT 'Fecha límite fijada por el Administrador para subsanar observaciones del protocolo (Fase 1/2)',
    fechaLimiteInformeFinal     DATE          NULL COMMENT 'Fecha límite formal fijada para la entrega del informe final (Fase 6)',
    fechaLimiteSubsanacionFinal DATE          NULL COMMENT 'Fecha límite fijada al devolver el informe final con observaciones (Fase 6/7)',


    FOREIGN KEY (idConvocatoria) REFERENCES inv_convocatorias(idConvocatoria),
    FOREIGN KEY (idSublinea)     REFERENCES inv_sublineas(idSublinea),
    FOREIGN KEY (idPrograma)     REFERENCES inv_programas(idPrograma),
    FOREIGN KEY (idGrupo)        REFERENCES inv_grupos_investigacion(idGrupo),
    FOREIGN KEY (idTipo)         REFERENCES inv_tipos_investigacion(idTipo),
    FOREIGN KEY (idObjetivoPnd)  REFERENCES inv_pnd_objetivos(idObjetivoPnd),
    FOREIGN KEY (idEntidadAliada) REFERENCES inv_entidades_externas(idEntidad),

    -- Extensiones CACES / SENESCYT
    hashActaAprobacion   TEXT NULL,
    fechaAprobacion      TIMESTAMP NULL,
    firmadoPor           INT(11) NULL,
    idDspaceHandle       VARCHAR(255)  NULL COMMENT 'Handle del Repositorio Digital DSpace',
    metadataCacesJson    JSON          NULL COMMENT 'Snapshot de indicadores para acreditación',
    impactos_json              JSON          NULL COMMENT 'Impactos del proyecto (Social, Científico, Económico, Político, Ambiental, Otro)',
    recursos_disponibles_json  JSON          NULL COMMENT 'Recursos disponibles del proyecto (JSON)',
    mml_json                   JSON          NULL COMMENT 'Matriz de Marco Lógico del proyecto (JSON)',
    bibliografia_json          JSON          NULL COMMENT 'Bibliografía APA del proyecto (JSON)',
    financiamientos_json       JSON          NULL COMMENT 'Fuentes de financiamiento del proyecto (JSON)',
    FOREIGN KEY (firmadoPor) REFERENCES usuarios(idUsuario) ON DELETE SET NULL,
    FOREIGN KEY (eliminadoPorUsuarioId) REFERENCES usuarios(idUsuario) ON DELETE SET NULL,
    KEY idx_proyectos_modalidad (modalidad)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_trazabilidad_proyectos (
    idTrazabilidad  INT AUTO_INCREMENT PRIMARY KEY,
    uuid            VARCHAR(36) NOT NULL UNIQUE,
    idProyecto      INT NOT NULL,
    idUsuario       INT(11) NULL,
    estadoAnterior  VARCHAR(50) NOT NULL,
    estadoNuevo     VARCHAR(50) NOT NULL,
    observacion     TEXT,
    fechaTransicion DATETIME DEFAULT CURRENT_TIMESTAMP,
    -- Seguridad del Núcleo: Cadena de Confianza (Blockchain-like Audit)
    hashAnterior    VARCHAR(100) NULL COMMENT 'Hash de la transición previa',
    hashActual      VARCHAR(100) NULL COMMENT 'Hash SHA-256 de esta transición (Integridad)',
    FOREIGN KEY (idProyecto) REFERENCES inv_proyectos(idProyecto) ON DELETE CASCADE,
    FOREIGN KEY (idUsuario) REFERENCES usuarios(idUsuario) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_proyecto_cambios_equipo (
    idCambioEquipo        INT AUTO_INCREMENT PRIMARY KEY,
    uuid                  VARCHAR(36)  NOT NULL UNIQUE,
    idProyecto            INT          NOT NULL,
    tipo                  VARCHAR(30)  NOT NULL,
    estado                VARCHAR(20)  NOT NULL DEFAULT 'PENDIENTE',
    cedulaObjetivo        VARCHAR(64)  NULL,
    rolPropuesto          VARCHAR(100) NULL,
    motivo                TEXT         NOT NULL,
    resolucionReferencia  VARCHAR(150) NULL,
    resolucionAprobacion  VARCHAR(150) NULL,
    observacion           TEXT         NULL,
    observacionRevision   TEXT         NULL,
    idSolicitante         INT(11)      NOT NULL,
    idRevisor             INT(11)      NULL,
    fechaSolicitud        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fechaRevision         DATETIME     NULL,
    fechaEfectiva         DATETIME     NULL,
    INDEX idx_cambio_equipo_proyecto (idProyecto),
    FOREIGN KEY (idProyecto)    REFERENCES inv_proyectos(idProyecto) ON DELETE CASCADE,
    FOREIGN KEY (idSolicitante) REFERENCES usuarios(idUsuario) ON DELETE RESTRICT,
    FOREIGN KEY (idRevisor)     REFERENCES usuarios(idUsuario) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_proyectos_carreras (
    idProyectoCarrera INT          AUTO_INCREMENT PRIMARY KEY,
    idProyecto        INT          NOT NULL,
    idCarrera         INT(11)      NOT NULL,
    modalidad         VARCHAR(100),
    FOREIGN KEY (idProyecto) REFERENCES inv_proyectos(idProyecto) ON DELETE CASCADE,
    FOREIGN KEY (idCarrera)  REFERENCES carreras(idCarrera)       ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_proyectos_dominios (
    idProyectoDominio INT AUTO_INCREMENT PRIMARY KEY,
    idProyecto        INT NOT NULL,
    idDominio         INT NOT NULL,
    FOREIGN KEY (idProyecto) REFERENCES inv_proyectos(idProyecto) ON DELETE CASCADE,
    FOREIGN KEY (idDominio)  REFERENCES inv_dominios(idDominio)   ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_proyecto_participantes (
    idParticipante   INT           AUTO_INCREMENT PRIMARY KEY,
    idProyecto       INT           NOT NULL,
    idUsuario        INT(11)       NOT NULL,
    tipoParticipante VARCHAR(20)   NOT NULL DEFAULT 'Docente' COMMENT 'Docente | Alumno | Externo',
    esDirector       TINYINT(1)    DEFAULT 0,
    rol              VARCHAR(100),
    nivelAcademico   VARCHAR(150),
    telefono         VARCHAR(20),
    horasSemanales   DECIMAL(4,1),
    activo           TINYINT(1)    DEFAULT 1,
    fecha_inicio     DATETIME      NULL,
    fecha_fin        DATETIME      NULL,
    motivo_cambio    VARCHAR(150)  NULL,
    FOREIGN KEY (idProyecto) REFERENCES inv_proyectos(idProyecto) ON DELETE CASCADE,
    FOREIGN KEY (idUsuario)  REFERENCES usuarios(idUsuario)       ON DELETE CASCADE,
    UNIQUE KEY uq_proyecto_usuario (idProyecto, idUsuario)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Participantes del proyecto: docentes, alumnos y externos unificados';

CREATE TABLE IF NOT EXISTS inv_objetivos_proyecto (
    idObjetivo    INT          AUTO_INCREMENT PRIMARY KEY,
    idProyecto    INT          NOT NULL,
    esGeneral     TINYINT(1)   NOT NULL DEFAULT 0,
    descripcion   TEXT         NOT NULL,
    orden         INT          DEFAULT 0,
    FOREIGN KEY (idProyecto) REFERENCES inv_proyectos(idProyecto) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_ods (
    idOds     INT          AUTO_INCREMENT PRIMARY KEY,
    eje       VARCHAR(50)  NOT NULL,
    numeroOds INT          NOT NULL UNIQUE,
    titulo    VARCHAR(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_presupuesto_items (
    idItem        INT           AUTO_INCREMENT PRIMARY KEY,
    idProyecto    INT           NOT NULL,
    categoria     VARCHAR(100)  NOT NULL,
    idPartida     VARCHAR(50)   NULL COMMENT 'Código de partida presupuestaria institucional',
    detalle       TEXT          NOT NULL,
    cantidad      DECIMAL(10,2) NOT NULL DEFAULT 1,
    valorUnitario DECIMAL(12,2) NOT NULL,
    valorTotal    DECIMAL(12,2) GENERATED ALWAYS AS (cantidad * valorUnitario) STORED,
    esGastoCapital TINYINT(1)   DEFAULT 0 COMMENT 'Diferenciación para reportes SENESCYT',
    FOREIGN KEY (idProyecto) REFERENCES inv_proyectos(idProyecto) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_productos (
    idProducto    INT          AUTO_INCREMENT PRIMARY KEY,
    uuid          VARCHAR(36)  NOT NULL UNIQUE,
    idProyecto    INT          NOT NULL,
    idTipoProducto INT         NOT NULL,
    titulo        VARCHAR(500) NOT NULL,
    cantidad      INT          NOT NULL DEFAULT 1,
    urlProducto   VARCHAR(512),
    -- Campos para Propiedad Intelectual e Innovación (SENADI / CACES)
    esPropiedadIntelectual TINYINT(1) DEFAULT 0,
    tipoPropiedadIntelectual VARCHAR(50) NULL COMMENT 'Software | ModeloUtilidad | DisenoIndustrial | Marca | SecretoIndustrial',
    numeroRegistro VARCHAR(100) NULL COMMENT 'Número de trámite o título SENADI',
    fechaRegistroSenadi DATE NULL,
    estadoSenadi  ENUM('NoAplica', 'Solicitado', 'EnExamen', 'Concedido', 'Denegado') DEFAULT 'NoAplica',
    trlActual     TINYINT      NULL DEFAULT 4 COMMENT 'Nivel de madurez tecnológica del activo (1-9)',
    urlCertificadoSenadi VARCHAR(512) NULL,
    metadataJson  JSON         NULL COMMENT 'Metadatos específicos según tipo (ISSN, ISBN, PatentID, TRL)',
    FOREIGN KEY (idProyecto) REFERENCES inv_proyectos(idProyecto) ON DELETE CASCADE,
    FOREIGN KEY (idTipoProducto) REFERENCES inv_cat_tipo_producto(idTipoProducto)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_cronograma (
    idActividad       INT           AUTO_INCREMENT PRIMARY KEY,
    uuid              VARCHAR(36)      NOT NULL UNIQUE,
    idProyecto        INT           NOT NULL,
    idObjetivo        INT           NOT NULL,
    numeroActividad   INT           NOT NULL,
    descripcion       TEXT          NOT NULL,
    recursosNecesarios TEXT,
    responsable       VARCHAR(255)  NULL COMMENT 'Nombre del investigador/estudiante responsable',
    entregable        TEXT          NULL COMMENT 'Entregable o evidencia esperada para el CACES',
    fechaInicioPrevista DATE,
    fechaFinPrevista    DATE,
    progreso            DECIMAL(5,2)  DEFAULT 0.00,
    ponderacion         DECIMAL(5,2)  DEFAULT 0.00 COMMENT 'Peso porcentual en el proyecto',
    esEntregableCaces   TINYINT(1)    DEFAULT 0    COMMENT 'Marca actividad como evidencia de acreditación',
    idActividadPadre    INT           NULL,
    colorHex            VARCHAR(7)    DEFAULT '#0070f3',
    FOREIGN KEY (idProyecto) REFERENCES inv_proyectos(idProyecto) ON DELETE CASCADE,
    FOREIGN KEY (idObjetivo) REFERENCES inv_objetivos_proyecto(idObjetivo) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_informes_avance (
    idInforme         INT           AUTO_INCREMENT PRIMARY KEY,
    uuid              VARCHAR(36)      NOT NULL UNIQUE,
    idProyecto        INT           NOT NULL,
    numeroInforme     INT           NOT NULL,
    fechaReporte      DATE          NOT NULL,
    resumenActividades TEXT         NOT NULL,
    -- Campos para Firma Electrónica (FirmaEC/Ecuador)
    esFirmadoDigital  TINYINT(1)    DEFAULT 0,
    hashFirma         TEXT,         -- Almacena el hash del documento firmado
    fechaFirma        TIMESTAMP     NULL,
    validadoPor       INT(11)       NULL, -- ID del Director de Investigación
    estado            ENUM('Pendiente','Aprobado','Observado') DEFAULT 'Pendiente',
    FOREIGN KEY (idProyecto) REFERENCES inv_proyectos(idProyecto) ON DELETE CASCADE,
    FOREIGN KEY (validadoPor) REFERENCES usuarios(idUsuario)      ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_evidencias (
    idEvidencia    INT           AUTO_INCREMENT PRIMARY KEY,
    uuid           VARCHAR(36)      NOT NULL UNIQUE,
    idInforme      INT           NOT NULL,
    idTipoEvidencia INT          NOT NULL,
    descripcion    VARCHAR(255),
    rutaArchivo    VARCHAR(512)  NOT NULL,
    metadataJson   JSON          NULL COMMENT 'Datos adicionales (Geolocalización, Hash del archivo)',
    fechaRegistro  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (idInforme) REFERENCES inv_informes_avance(idInforme) ON DELETE CASCADE,
    FOREIGN KEY (idTipoEvidencia) REFERENCES inv_cat_tipo_evidencia(idTipoEvidencia)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_gastos (
    idGasto           INT           AUTO_INCREMENT PRIMARY KEY,
    uuid              VARCHAR(36)   NOT NULL UNIQUE,
    idProyecto        INT           NOT NULL,
    idItem            INT           NOT NULL, -- Referencia al ítem del presupuesto (§4)
    monto             DECIMAL(12,2) NOT NULL,
    fechaGasto        DATE          NOT NULL,
    numeroFactura     VARCHAR(100),
    rucProveedor      VARCHAR(13)   NULL COMMENT 'RUC de 13 dígitos del proveedor emisor (SRI)',
    responsableNombre VARCHAR(150)  NULL COMMENT 'Nombre del integrante o responsable que ejecutó el gasto',
    descripcion       TEXT,
    idEvidencia       INT           NULL, -- Vinculación con la foto de la factura
    FOREIGN KEY (idProyecto) REFERENCES inv_proyectos(idProyecto) ON DELETE CASCADE,
    FOREIGN KEY (idItem)     REFERENCES inv_presupuesto_items(idItem) ON DELETE RESTRICT,
    FOREIGN KEY (idEvidencia) REFERENCES inv_evidencias(idEvidencia)  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_revisiones_pares (
    idRevision        INT           AUTO_INCREMENT PRIMARY KEY,
    uuid              VARCHAR(36)      NOT NULL UNIQUE,
    idProyecto        INT           NOT NULL,
    idRevisor         INT(11)       NULL COMMENT 'Referencia al evaluador (interno o externo) en la tabla usuarios',
    fechaAsignacion   TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
    fechaLimite       DATE          NOT NULL,
    fechaCompletado   TIMESTAMP     NULL COMMENT 'Fecha en que el árbitro completó su evaluación. Usado para el KPI de tiempo promedio.',
    dictamenRevisor   ENUM('Pendiente', 'Aprueba', 'Rechaza') DEFAULT 'Pendiente' COMMENT 'Dictamen individual del árbitro, calculado al completar evaluación (>=70=Aprueba).',
    estado            ENUM('Pendiente', 'Completada', 'Rechazada', 'Expirada') DEFAULT 'Pendiente',
    esExterno         TINYINT(1)    DEFAULT 0,
    esDobleCiego      TINYINT(1)    DEFAULT 1 COMMENT 'Si es 1, el núcleo oculta identidades',
    puntajeTotal      DECIMAL(5,2)  NULL,
    observacionesGral TEXT,
    detalles_json     JSON          NULL COMMENT 'Desglose por criterio de evaluación (Criterio, Puntaje, Observaciones)',
    FOREIGN KEY (idProyecto) REFERENCES inv_proyectos(idProyecto) ON DELETE CASCADE,
    FOREIGN KEY (idRevisor)  REFERENCES usuarios(idUsuario)      ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_usuarios_metadata (
    idMetadata           INT          AUTO_INCREMENT PRIMARY KEY,
    uuid                 VARCHAR(36)     NOT NULL,
    idUsuario            INT(11)      NOT NULL UNIQUE,
    orcidId              VARCHAR(20)  NULL,
    scopusId             VARCHAR(30)  NULL,
    googleScholarUrl     VARCHAR(255) NULL,
    researchGateUrl      VARCHAR(255) NULL,
    especialidad         TEXT         NULL,
    gradoAcademicoMaximo VARCHAR(100) NULL,
    aceptoTerminosFirma  TINYINT(1)   DEFAULT 0 COMMENT 'Consentimiento explícito para el uso de la firma digital en memoria RAM',
    fechaConsentimientoFirma TIMESTAMP NULL,
    configuracion        JSON         NULL,
    fechaRegistro        TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
    fechaUltimoAcceso    TIMESTAMP    NULL,
    version              INT          DEFAULT 1,
    UNIQUE KEY uq_usermeta_uuid (uuid),
    FOREIGN KEY (idUsuario) REFERENCES usuarios(idUsuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='[SISTEMA] Perfil CACES y SENESCYT';

CREATE TABLE IF NOT EXISTS inv_backup_logs (
    idBackup            INT           AUTO_INCREMENT PRIMARY KEY,
    uuid                VARCHAR(36)   NOT NULL UNIQUE,
    fechaBackup         TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
    tipo                ENUM('Completo', 'BaseDatos', 'Archivos') NOT NULL,
    destino             VARCHAR(255)  NOT NULL COMMENT 'Ej: Local, Google Drive, AWS S3, OneDrive',
    nombreArchivo       VARCHAR(255)  NOT NULL COMMENT 'Nombre del archivo zip/sql de respaldo',
    tamanioBytes        BIGINT        NOT NULL,
    estado              ENUM('Exitoso', 'Fallido', 'En_Proceso') DEFAULT 'En_Proceso',
    hashVerificacion    VARCHAR(64)   NULL COMMENT 'Hash SHA-256 para validación de integridad',
    errorMensaje        TEXT          NULL,
    ejecutadoPor        INT(11)       NULL COMMENT 'Usuario que inició el respaldo (NULL para automático/cron)',
    FOREIGN KEY (ejecutadoPor) REFERENCES usuarios(idUsuario) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='[SEGURIDAD] Registro y trazabilidad de copias de seguridad (LOPDP Art. 47 & EGSI)';

CREATE TABLE IF NOT EXISTS inv_dispositivos_tokens (
    idToken             INT          AUTO_INCREMENT PRIMARY KEY,
    idUsuario           INT(11)      NOT NULL,
    deviceToken         VARCHAR(512) NOT NULL,
    plataforma          VARCHAR(20)  DEFAULT 'Web', -- Web, iOS, Android
    ultimaSincronizacion TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_device_token (deviceToken(191)),
    FOREIGN KEY (idUsuario) REFERENCES usuarios(idUsuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='[MÓVIL] Almacén de tokens para Push Notifications (FCM)';

CREATE TABLE IF NOT EXISTS inv_magic_links (
    id_magic_link         INT          AUTO_INCREMENT PRIMARY KEY,
    id_usuario            INT(11)      NOT NULL,
    token_hash            VARCHAR(64)  NOT NULL,
    fecha_creacion        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_expiracion      DATETIME     NOT NULL,
    utilizado             TINYINT(1)   NOT NULL DEFAULT 0,
    fecha_utilizado       DATETIME     NULL,
    ip_creacion           VARCHAR(45)  NULL,
    ip_utilizacion        VARCHAR(45)  NULL,
    user_agent            VARCHAR(255) NULL,
    codigo_pin_handoff    VARCHAR(12)  NULL,
    fecha_expiracion_pin  DATETIME     NULL,
    proposito             VARCHAR(30)  NOT NULL DEFAULT 'MAGIC_LINK' COMMENT 'MAGIC_LINK | PASSWORD_RECOVERY',
    UNIQUE KEY uk_token_hash (token_hash),
    FOREIGN KEY (id_usuario) REFERENCES usuarios(idUsuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='[SISTEMA] Token pool: magic links de autenticación y recuperación de contraseña';

CREATE TABLE IF NOT EXISTS inv_config_indicadores (
    idConfig            INT           AUTO_INCREMENT PRIMARY KEY,
    idInstitucion       INT           DEFAULT 1,
    codigoIndicador     VARCHAR(20)   NOT NULL COMMENT 'Ej: E1.PLAN, E2.PROD, PUB-1',
    nombreIndicador     VARCHAR(255)  NOT NULL,
    descripcion         TEXT,
    tipoDato            ENUM('Cantidad', 'Monto', 'Booleano', 'Porcentaje') DEFAULT 'Cantidad',
    valorReferencia     DECIMAL(12,2) COMMENT 'Meta cuantitativa (ej: 0.5 publicaciones/investigador)',
    -- UMBRALES DINÁMICOS: Permiten cambiar las metas del CACES sin tocar código C#
    umbralCumplido      DECIMAL(12,2) NULL COMMENT 'Porcentaje mínimo para estado CUMPLIDO (ej: 80.00)',
    umbralEnProceso     DECIMAL(12,2) NULL COMMENT 'Porcentaje mínimo para estado EN PROCESO (ej: 50.00)',
    -- FÓRMULA: Identificador de la función de cálculo en el motor de reportes
    formulaCalculo      VARCHAR(50)   NULL COMMENT 'Clave de la fórmula de cálculo: PND_ALIGNMENT, PROD_RATE, INNOVATION_PCT, STUDENT_LINK, BUDGET_EXEC',
    unidadMedida        VARCHAR(50)   NULL COMMENT 'Ej: publicaciones/investigador, % proyectos, $',
    añoNormativa        INT           NOT NULL COMMENT 'Año del modelo de evaluación (ej: 2024)',
    activo              TINYINT(1)    DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inv_config_workflow (
    idWorkflow              INT           AUTO_INCREMENT PRIMARY KEY,
    idTipoProyecto          INT           NULL         COMMENT 'NULL = aplica a todos los tipos de proyecto',
    estadoOrigen            VARCHAR(50)   NOT NULL     COMMENT 'Estado desde el que se puede ejecutar la transición',
    estadoDestino           VARCHAR(50)   NOT NULL     COMMENT 'Estado al que se pasa tras la transición',
    rolRequerido            VARCHAR(100)  NULL         COMMENT 'Rol que puede ejecutar esta transición (NULL = cualquier rol con acceso al proyecto)',
    requiereObservacion     TINYINT(1)    NOT NULL DEFAULT 1 COMMENT '1 si el usuario debe escribir una justificación',
    activo                  TINYINT(1)    NOT NULL DEFAULT 1,

    -- ATRIBUTOS DE NEGOCIO DEL ESTADO DESTINO
    -- Estas columnas centralizan la lógica que antes estaba quemada en 7+ archivos C#.
    -- El WorkflowEngineService debe consultarlas en lugar de usar arrays hardcodeados.
    contabilizaCargaHoraria TINYINT(1)    NOT NULL DEFAULT 0
        COMMENT '1 si los proyectos en estadoDestino consumen horas del distributivo docente SIGAFI',
    permiteInformesAvance   TINYINT(1)    NOT NULL DEFAULT 0
        COMMENT '1 si se pueden crear Informes de Avance cuando el proyecto está en estadoDestino',
    permiteRegistroEgresos  TINYINT(1)    NOT NULL DEFAULT 0
        COMMENT '1 si se pueden registrar gastos/egresos cuando el proyecto está en estadoDestino',
    permiteGastosCapital    TINYINT(1)    NOT NULL DEFAULT 0
        COMMENT '1 si se permiten gastos de capital (bienes) en estadoDestino',
    esEstadoFinal           TINYINT(1)    NOT NULL DEFAULT 0
        COMMENT '1 si estadoDestino es un estado terminal (sin más transiciones salvo excepción)',

    -- APARIENCIA EN LA INTERFAZ
    -- Evita que el frontend tenga colores de estado quemados en TypeScript.
    etiquetaUi              VARCHAR(80)   NULL         COMMENT 'Etiqueta legible para el usuario final en la UI',
    colorHex                VARCHAR(7)    NULL         COMMENT 'Color hexadecimal para badges y filtros de la UI (ej: #3B82F6)',

    UNIQUE KEY uk_origen_destino_tipo (estadoOrigen, estadoDestino, idTipoProyecto),
    CONSTRAINT fk_workflow_tipo FOREIGN KEY (idTipoProyecto) REFERENCES inv_tipos_investigacion(idTipo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    COMMENT 'Motor de Flujos CACES — Única fuente de verdad para estados y sus atributos de negocio';

-- =============================================================================
-- SECCION 3: VISTA CONSOLIDADA DE CALENDARIO — 1 VISTA
-- =============================================================================

CREATE OR REPLACE VIEW v_inv_calendario_eventos AS

-- 1. Hitos normativos e individuales (doc_calendario_eventos_normativos filtrados por rbac_sistema 'diitra')
SELECT
    CONCAT('NORM-', cal.idEvento)           AS idEventoCalendario,
    cal.uuid,
    cal.titulo,
    cal.descripcion,
    IF(cal.tipoEvento IN ('Normativo','Academico','Institucional','Feriado'), 'Normativo', 'Personal') AS categoriaGlobal,
    cal.tipoEvento                          AS subcategoria,
    cal.fechaInicio,
    cal.fechaFin,
    cal.esTodoElDia,
    cal.colorHex,
    NULL                                    AS idEntidadOrigen,
    NULL                                    AS uuidEntidadOrigen,
    'CALENDARIO_NORMATIVO'                  AS tipoEntidadOrigen,
    cal.urlAccion,
    cal.rolesVisibles,
    cal.activo,
    cal.esPrivado,
    cal.prioridad,
    cal.estado,
    cal.creadoPor,
    cal.alertaDias,
    cal.recurrenciaAnual
FROM doc_calendario_eventos_normativos cal
INNER JOIN rbac_sistema rs ON rs.idSistema = cal.id_sistema AND LOWER(rs.codigo) = 'diitra'

UNION ALL

-- 2. Apertura de convocatorias
SELECT
    CONCAT('CONV-APE-', idConvocatoria),
    uuid,
    CONCAT('Apertura: ', titulo),
    CONCAT('Convocatoria ', codigoConvocatoria, ' - Inicio del período de postulación.'),
    'Convocatoria',
    'AperturaConvocatoria',
    fechaApertura,
    NULL,
    1,
    '#3B82F6',
    idConvocatoria,
    uuid,
    'CONVOCATORIA',
    NULL,
    NULL,
    IF(estado IN ('Borrador','Abierta','Cerrada'), 1, 0),
    0                                       AS esPrivado,
    'Media'                                 AS prioridad,
    'Pendiente'                             AS estado,
    NULL                                    AS creadoPor,
    NULL                                    AS alertaDias,
    0                                       AS recurrenciaAnual
FROM inv_convocatorias

UNION ALL

-- 3. Cierre de convocatorias
SELECT
    CONCAT('CONV-CIE-', idConvocatoria),
    uuid,
    CONCAT('Cierre: ', titulo),
    CONCAT('Convocatoria ', codigoConvocatoria, ' - Fecha límite de postulación.'),
    'Convocatoria',
    'CierreConvocatoria',
    fechaCierre,
    NULL,
    1,
    '#F97316',
    idConvocatoria,
    uuid,
    'CONVOCATORIA',
    NULL,
    NULL,
    IF(estado IN ('Borrador','Abierta','Cerrada'), 1, 0),
    0                                       AS esPrivado,
    'Media'                                 AS prioridad,
    'Pendiente'                             AS estado,
    NULL                                    AS creadoPor,
    NULL                                    AS alertaDias,
    0                                       AS recurrenciaAnual
FROM inv_convocatorias

UNION ALL

-- 5. Inicio de proyectos activos
SELECT
    CONCAT('PROY-INI-', idProyecto),
    uuid,
    CONCAT('Inicio: ', titulo),
    CONCAT('Fecha de inicio del proyecto ', COALESCE(codigoInstitucional, uuid)),
    'Proyecto',
    'InicioProyecto',
    fechaInicio,
    NULL,
    1,
    '#10B981',
    idProyecto,
    uuid,
    'PROYECTO',
    NULL,
    'DIITRA_ADMIN',
    IF(estado NOT IN ('Borrador','Anulado','Rechazado') AND activo = 1, 1, 0),
    0                                       AS esPrivado,
    'Media'                                 AS prioridad,
    'Pendiente'                             AS estado,
    NULL                                    AS creadoPor,
    NULL                                    AS alertaDias,
    0                                       AS recurrenciaAnual
FROM inv_proyectos
WHERE fechaInicio IS NOT NULL

UNION ALL

-- 6. Vencimiento de proyectos activos
SELECT
    CONCAT('PROY-FIN-', idProyecto),
    uuid,
    CONCAT('Vencimiento: ', titulo),
    CONCAT('Fecha de cierre planificada del proyecto ', COALESCE(codigoInstitucional, uuid)),
    'Proyecto',
    'VencimientoProyecto',
    fechaFin,
    NULL,
    1,
    '#EF4444',
    idProyecto,
    uuid,
    'PROYECTO',
    NULL,
    NULL,
    IF(estado IN ('En Ejecución','Aprobado') AND activo = 1, 1, 0),
    0                                       AS esPrivado,
    'Alta'                                  AS prioridad,
    'Pendiente'                             AS estado,
    NULL                                    AS creadoPor,
    NULL                                    AS alertaDias,
    0                                       AS recurrenciaAnual
FROM inv_proyectos
WHERE fechaFin IS NOT NULL

UNION ALL

-- 7. Entrega de informes de avance pendientes
SELECT
    CONCAT('INF-', ia.idInforme),
    ia.uuid,
    CONCAT('Informe #', ia.numeroInforme, ': ', p.titulo),
    CONCAT('Entrega del Informe de Avance N° ', ia.numeroInforme),
    'Monitoreo',
    'InformeAvance',
    ia.fechaReporte,
    NULL,
    1,
    '#8B5CF6',
    ia.idProyecto,
    p.uuid,
    'INFORME_AVANCE',
    NULL,
    NULL,
    IF(ia.estado = 'Pendiente', 1, 0),
    0                                       AS esPrivado,
    'Media'                                 AS prioridad,
    'Pendiente'                             AS estado,
    NULL                                    AS creadoPor,
    NULL                                    AS alertaDias,
    0                                       AS recurrenciaAnual
FROM inv_informes_avance ia
JOIN inv_proyectos p ON p.idProyecto = ia.idProyecto

UNION ALL

-- 8. Plazos de peer review pendientes
SELECT
    CONCAT('REV-', r.idRevision),
    r.uuid,
    CONCAT('Plazo de evaluación: ', p.titulo),
    'Fecha límite para completar la evaluación por pares del proyecto.',
    'PeerReview',
    'PlazoPeerReview',
    r.fechaLimite,
    NULL,
    1,
    '#EC4899',
    r.idProyecto,
    p.uuid,
    'PEER_REVIEW',
    NULL,
    'DIITRA_ADMIN,DIITRA_REVISOR_EXTERNO',
    IF(r.estado = 'Pendiente', 1, 0),
    0                                       AS esPrivado,
    'Alta'                                  AS prioridad,
    'Pendiente'                             AS estado,
    NULL                                    AS creadoPor,
    NULL                                    AS alertaDias,
    0                                       AS recurrenciaAnual
FROM inv_revisiones_pares r
JOIN inv_proyectos p ON p.idProyecto = r.idProyecto

UNION ALL

-- 9. Plazo de subsanación de protocolo (Fase 1/2)
SELECT
    CONCAT('SUB-PROT-', p.idProyecto),
    p.uuid,
    CONCAT('Plazo de Subsanación: ', p.titulo),
    'Fecha límite para corregir y reenviar el protocolo de investigación.',
    'Proyecto',
    'SubsanacionProtocolo',
    p.fechaLimiteSubsanacion,
    NULL,
    1,
    '#F59E0B',
    p.idProyecto,
    p.uuid,
    'PROYECTO',
    CONCAT('/investigacion/workspace/protocolo-investigacion/', p.uuid),
    NULL,
    IF(p.estado IN ('En Corrección', 'En Correccion') AND (p.activo = 1 OR p.activo IS NULL), 1, 0),
    0                                       AS esPrivado,
    'Alta'                                  AS prioridad,
    'Pendiente'                             AS estado,
    NULL                                    AS creadoPor,
    NULL                                    AS alertaDias,
    0                                       AS recurrenciaAnual
FROM inv_proyectos p
WHERE p.fechaLimiteSubsanacion IS NOT NULL

UNION ALL

-- 10. Plazo de entrega de informe final (Fase 6)
SELECT
    CONCAT('INF-FIN-', p.idProyecto),
    p.uuid,
    CONCAT('Entrega Informe Final: ', p.titulo),
    'Fecha límite para la consolidación, firma y entrega del informe final.',
    'Proyecto',
    'EntregaInformeFinal',
    COALESCE(p.fechaLimiteSubsanacionFinal, p.fechaLimiteInformeFinal, p.fechaFin),
    NULL,
    1,
    '#3B82F6',
    p.idProyecto,
    p.uuid,
    'PROYECTO',
    CONCAT('/investigacion/workspace/informe-final/', p.uuid),
    NULL,
    IF(p.estado = 'En Ejecución' AND (p.activo = 1 OR p.activo IS NULL), 1, 0),
    0                                       AS esPrivado,
    'Alta'                                  AS prioridad,
    'Pendiente'                             AS estado,
    NULL                                    AS creadoPor,
    NULL                                    AS alertaDias,
    0                                       AS recurrenciaAnual
FROM inv_proyectos p
WHERE (p.fechaLimiteInformeFinal IS NOT NULL OR p.fechaLimiteSubsanacionFinal IS NOT NULL);

-- =============================================================================
-- SECCION 4: TRIGGERS DE GENERACION AUTOMATICA DE UUID (MySQL 5.7) — 29 TRIGGERS
-- =============================================================================

DROP TRIGGER IF EXISTS trg_doc_notif_uuid;
CREATE TRIGGER trg_doc_notif_uuid BEFORE INSERT ON doc_notificaciones FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_doc_usermeta_uuid;
CREATE TRIGGER trg_doc_usermeta_uuid BEFORE INSERT ON doc_usuarios_metadata FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_doc_lopdp_auditoria_uuid;
CREATE TRIGGER trg_doc_lopdp_auditoria_uuid BEFORE INSERT ON doc_lopdp_auditoria_datos FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_doc_email_tpl_uuid;
CREATE TRIGGER trg_doc_email_tpl_uuid BEFORE INSERT ON doc_email_templates FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_doc_email_grp_uuid;
CREATE TRIGGER trg_doc_email_grp_uuid BEFORE INSERT ON doc_email_grupos FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_doc_email_hist_uuid;
CREATE TRIGGER trg_doc_email_hist_uuid BEFORE INSERT ON doc_email_historial FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_doc_cal_norm_uuid;
CREATE TRIGGER trg_doc_cal_norm_uuid BEFORE INSERT ON doc_calendario_eventos_normativos FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_doc_feedback_uuid;
CREATE TRIGGER trg_doc_feedback_uuid BEFORE INSERT ON doc_feedback_reportes FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_proyectos_uuid;
CREATE TRIGGER trg_proyectos_uuid BEFORE INSERT ON inv_proyectos FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_convocatorias_uuid;
CREATE TRIGGER trg_convocatorias_uuid BEFORE INSERT ON inv_convocatorias FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_lineas_uuid;
CREATE TRIGGER trg_lineas_uuid BEFORE INSERT ON inv_lineas_investigacion FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_cronograma_uuid;
CREATE TRIGGER trg_cronograma_uuid BEFORE INSERT ON inv_cronograma FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_infinforme_uuid;
CREATE TRIGGER trg_infinforme_uuid BEFORE INSERT ON inv_informes_avance FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_evidencia_uuid;
CREATE TRIGGER trg_evidencia_uuid BEFORE INSERT ON inv_evidencias FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_gasto_uuid;
CREATE TRIGGER trg_gasto_uuid BEFORE INSERT ON inv_gastos FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_revisiones_uuid;
CREATE TRIGGER trg_revisiones_uuid BEFORE INSERT ON inv_revisiones_pares FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_prod_uuid;
CREATE TRIGGER trg_prod_uuid BEFORE INSERT ON inv_cat_tipo_producto FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_evid_cat_uuid;
CREATE TRIGGER trg_evid_cat_uuid BEFORE INSERT ON inv_cat_tipo_evidencia FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_ent_ext_uuid;
CREATE TRIGGER trg_ent_ext_uuid BEFORE INSERT ON inv_entidades_externas FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_productos_uuid;
CREATE TRIGGER trg_productos_uuid BEFORE INSERT ON inv_productos FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_programas_uuid;
CREATE TRIGGER trg_programas_uuid BEFORE INSERT ON inv_programas FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_dominios_uuid;
CREATE TRIGGER trg_dominios_uuid BEFORE INSERT ON inv_dominios FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_sublineas_uuid;
CREATE TRIGGER trg_sublineas_uuid BEFORE INSERT ON inv_sublineas FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_tipos_inv_uuid;
CREATE TRIGGER trg_tipos_inv_uuid BEFORE INSERT ON inv_tipos_investigacion FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_grupos_uuid;
CREATE TRIGGER trg_grupos_uuid BEFORE INSERT ON inv_grupos_investigacion FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_pnd_obj_uuid;
CREATE TRIGGER trg_pnd_obj_uuid BEFORE INSERT ON inv_pnd_objetivos FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_trazabilidad_uuid;
CREATE TRIGGER trg_trazabilidad_uuid BEFORE INSERT ON inv_trazabilidad_proyectos FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_usermeta_uuid;
CREATE TRIGGER trg_usermeta_uuid BEFORE INSERT ON inv_usuarios_metadata FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

DROP TRIGGER IF EXISTS trg_backup_logs_uuid;
CREATE TRIGGER trg_backup_logs_uuid BEFORE INSERT ON inv_backup_logs FOR EACH ROW SET NEW.uuid = IFNULL(NULLIF(NEW.uuid, ''), UUID());

SET FOREIGN_KEY_CHECKS = 1;
