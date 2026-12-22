-- =============================================================================
--  ADVERTENCIA DE SEGURIDAD - AMBIENTE DE DESARROLLO
--  Este script está diseñado para el despliegue del módulo de INVESTIGACIÓN (DIITRA).
--
--  ARQUITECTURA COMPARTIDA CON DOSIER (NO DUPLICAR TABLAS):
--    - PRERREQUISITO: Ejecutar antes 'dosier/scripts/base_datos/01_sistema_base.sql',
--      única fuente de verdad de las tablas transversales compartidas ('doc_*',
--      aisladas por id_sistema -> rbac_sistema: 9 = dosier, 10 = diitra).
--    - PROHIBIDO duplicar CREATE TABLE 'doc_*' en este script; cualquier columna o
--      ajuste estructural de tablas compartidas (auditoría, notificaciones, LOPDP,
--      motor documental, firmas, cowork, correo, calendario, feedback) debe hacerse
--      exclusivamente en 'dosier/scripts/base_datos/01_sistema_base.sql'.
--    - Este script SOLO recrea tablas propias 'inv_*', vistas 'v_inv_*' y semillas
--      de DIITRA (id_sistema = 10) en 'doc_*'.
--    - NO modifica, elimina ni altera tablas institucionales SIGAFI ni datos de DOSIER.
-- =============================================================================

USE sigafi_es;

SET FOREIGN_KEY_CHECKS = 0;
SET SQL_SAFE_UPDATES = 0;

-- Garantizar registro idempotente de 'diitra' en rbac_sistema antes de semillas en doc_*
INSERT INTO rbac_sistema (codigo, detalle, url, icono)
SELECT 'diitra', 'Dpto. Investigación e Innovación Traversari', NULL, NULL
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM rbac_sistema WHERE LOWER(codigo) = 'diitra');

SET @id_sistema_diitra := COALESCE((SELECT idSistema FROM rbac_sistema WHERE LOWER(codigo) = 'diitra' LIMIT 1), 10);

-- =============================================================================
-- LIMPIEZA PREVIA (Solo tablas de dominio exclusivo DIITRA 'inv_')
-- =============================================================================

DROP TABLE IF EXISTS
    -- Infraestructura exclusiva DIITRA (las 18 tablas transversales + firma viven en doc_*)
    inv_backup_logs,
    inv_lopdp_consentimientos,
    inv_tokens_acceso,
    inv_usuarios_metadata,
    inv_dispositivos_tokens,
    inv_config_indicadores,
    inv_magic_links,

    -- Núcleo V3 (Secciones 1-9)
    inv_transferencias,
    inv_gastos,
    inv_evidencias,
    inv_informes_avance,
    inv_bibliografia_proyecto,
    inv_cronograma,
    inv_impactos_proyecto,
    inv_cat_impactos,
    inv_cat_roles,
    inv_proyectos_ods,
    inv_ods,
    inv_ods_ejes,
    inv_financiamientos,
    inv_presupuesto_items,
    inv_recursos_disponibles,
    inv_objetivos_proyecto,
    inv_productos,
    inv_proyecto_participantes,
    inv_proyectos_carreras,
    inv_proyectos_dominios,
    inv_trazabilidad_proyectos,
    inv_proyecto_cambios_equipo,
    inv_proyecto_extensiones,
    inv_proyectos,
    inv_convocatoria_tipos,
    inv_convocatorias,
    inv_rubrica_criterios,
    inv_rubricas,
    inv_tipos_convocatoria,
    inv_agendas_zonales,
    inv_sublineas,
    inv_lineas_investigacion,
    inv_programas,
    inv_grupos_lineas,
    inv_grupos_carreras,
    inv_grupos_miembros,
    inv_grupos_investigacion,
    inv_dominios_carrera,
    inv_dominios,
    inv_tipos_investigacion,
    inv_revisiones_pares,
    inv_evaluaciones_detalle,
    inv_proyectos_documentos_adjuntos,
    inv_proyectos_mml,
    inv_pnd_objetivos,

    -- Catálogos y Configuración adicionales
    inv_cat_tipo_producto,
    inv_cat_tipo_evidencia,
    inv_entidades_externas,
    inv_config_workflow;

-- #############################################################################
-- SECCIÓN 1: CATÁLOGOS BASE
-- #############################################################################

CREATE TABLE inv_lineas_investigacion (
    idLinea              INT          AUTO_INCREMENT PRIMARY KEY,
    uuid                 VARCHAR(36)     NOT NULL UNIQUE,
    codigoLinea          VARCHAR(30)  NOT NULL UNIQUE,
    nombreLinea          VARCHAR(255) NOT NULL,
    descripcion          TEXT,
    activo               TINYINT(1)   DEFAULT 1,
    fechaRegistro        TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE inv_programas (
    idPrograma    INT          AUTO_INCREMENT PRIMARY KEY,
    uuid          VARCHAR(36)     NOT NULL UNIQUE,
    nombre        VARCHAR(255) NOT NULL,
    activo        TINYINT(1)   DEFAULT 1,
    fechaRegistro TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE inv_dominios (
    idDominio     INT          AUTO_INCREMENT PRIMARY KEY,
    uuid          VARCHAR(36)     NOT NULL UNIQUE,
    nombre        VARCHAR(255) NOT NULL,
    activo        TINYINT(1)   DEFAULT 1,
    fechaRegistro TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE inv_sublineas (
    idSublinea    INT          AUTO_INCREMENT PRIMARY KEY,
    uuid          VARCHAR(36)     NOT NULL UNIQUE,
    idLinea       INT          NOT NULL,
    nombre        VARCHAR(255) NOT NULL,
    activo        TINYINT(1)   DEFAULT 1,
    FOREIGN KEY (idLinea) REFERENCES inv_lineas_investigacion(idLinea) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE inv_tipos_investigacion (
    idTipo        INT          AUTO_INCREMENT PRIMARY KEY,
    uuid          VARCHAR(36)     NOT NULL UNIQUE,
    nombre        VARCHAR(100) NOT NULL,
    idTipoPadre   INT          NULL,
    activo        TINYINT(1)   DEFAULT 1,
    FOREIGN KEY (idTipoPadre) REFERENCES inv_tipos_investigacion(idTipo) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Catálogo SENESCYT: Básica, Aplicada, Experimental';

-- NÚCLEO PROFESIONAL: CATÁLOGO DE PRODUCTOS (Investigación + Innovación)
CREATE TABLE inv_cat_tipo_producto (
    idTipoProducto   INT          AUTO_INCREMENT PRIMARY KEY,
    uuid             VARCHAR(36)     NOT NULL UNIQUE,
    nombre           VARCHAR(100) NOT NULL,
    categoria        ENUM('Académico', 'Tecnológico', 'Innovación', 'Transferencia') NOT NULL,
    requiereRegistro TINYINT(1)   DEFAULT 0 COMMENT 'Si requiere SENADI / SENESCYT',
    activo           TINYINT(1)   DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- NÚCLEO PROFESIONAL: CATÁLOGO DE EVIDENCIAS
CREATE TABLE inv_cat_tipo_evidencia (
    idTipoEvidencia  INT          AUTO_INCREMENT PRIMARY KEY,
    uuid             VARCHAR(36)     NOT NULL UNIQUE,
    nombre           VARCHAR(100) NOT NULL,
    descripcion      VARCHAR(255),
    extensiones      VARCHAR(50)  DEFAULT 'pdf,jpg,png,zip',
    activo           TINYINT(1)   DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- NÚCLEO PROFESIONAL: CATÁLOGO INSTITUCIONAL DE ROLES
CREATE TABLE inv_cat_roles (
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

-- NÚCLEO PROFESIONAL: ENTIDADES EXTERNAS (Empresas y Aliados)
CREATE TABLE inv_entidades_externas (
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

CREATE TABLE inv_grupos_investigacion (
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

CREATE TABLE inv_pnd_objetivos (
    idObjetivoPnd   INT          AUTO_INCREMENT PRIMARY KEY,
    uuid            VARCHAR(36)     NOT NULL UNIQUE,
    codigo          VARCHAR(20)  NOT NULL UNIQUE,
    nombre          VARCHAR(255) NOT NULL,
    descripcion     TEXT,
    activo          TINYINT(1)   DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Catálogo del Plan Nacional de Desarrollo (SENESCYT)';

-- Los objetivos del Plan Nacional de Desarrollo se insertan en la sección de datos semilla al final.

CREATE TABLE inv_grupos_lineas (
    idGrupo INT NOT NULL,
    idLinea INT NOT NULL,
    PRIMARY KEY (idGrupo, idLinea),
    FOREIGN KEY (idGrupo) REFERENCES inv_grupos_investigacion(idGrupo) ON DELETE CASCADE,
    FOREIGN KEY (idLinea) REFERENCES inv_lineas_investigacion(idLinea) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE inv_grupos_carreras (
    idGrupo   INT NOT NULL,
    idCarrera INT(11) NOT NULL,
    PRIMARY KEY (idGrupo, idCarrera),
    FOREIGN KEY (idGrupo)   REFERENCES inv_grupos_investigacion(idGrupo) ON DELETE CASCADE,
    FOREIGN KEY (idCarrera) REFERENCES carreras(idCarrera)              ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Vinculación de grupos con programas académicos';

CREATE TABLE inv_grupos_miembros (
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

-- #############################################################################
-- CATALOGOS DE CONVOCATORIA (EXCELENCIA 2026)
-- #############################################################################

CREATE TABLE inv_tipos_convocatoria (
    idTipoConvocatoria INT AUTO_INCREMENT PRIMARY KEY,
    nombre             VARCHAR(100) NOT NULL,
    descripcion        VARCHAR(255)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Los tipos de convocatoria se insertan en la sección de datos semilla al final.

CREATE TABLE inv_rubricas (
    idRubrica      INT          AUTO_INCREMENT PRIMARY KEY,
    nombre         VARCHAR(255) NOT NULL,
    descripcion    TEXT,
    version        VARCHAR(20)  DEFAULT '1.0',
    activo         TINYINT(1)   DEFAULT 1,
    fechaRegistro  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
    criterios_json JSON         NULL COMMENT 'Criterios dinámicos de evaluación (IdCriterio, Nombre, Descripcion, PesoPorcentaje, Orden)'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Las rúbricas se insertan en la sección de datos semilla al final.

CREATE TABLE inv_convocatorias (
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

CREATE TABLE inv_convocatoria_tipos (
    idConvocatoria     INT NOT NULL,
    idTipoConvocatoria INT NOT NULL,
    PRIMARY KEY (idConvocatoria, idTipoConvocatoria),
    INDEX idx_conv_tipos_tipo (idTipoConvocatoria),
    FOREIGN KEY (idConvocatoria) REFERENCES inv_convocatorias(idConvocatoria) ON DELETE CASCADE,
    FOREIGN KEY (idTipoConvocatoria) REFERENCES inv_tipos_convocatoria(idTipoConvocatoria) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- #############################################################################
-- SECCIÓN 2: PROYECTO Y PARTICIPANTES
-- #############################################################################

CREATE TABLE inv_proyectos (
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

-- Trazabilidad de Estados para Auditoría (CACES)
CREATE TABLE inv_trazabilidad_proyectos (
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

-- Solicitudes formales de cambio de equipo de proyecto (ALTA, BAJA, CAMBIO_DIRECTOR, CAMBIO_GRUPO)
CREATE TABLE inv_proyecto_cambios_equipo (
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

-- Nota: Auditoría administrativa (doc_audit_admin) gestionada en 01_sistema_base.sql (id_sistema = 10)

CREATE TABLE inv_proyectos_carreras (
    idProyectoCarrera INT          AUTO_INCREMENT PRIMARY KEY,
    idProyecto        INT          NOT NULL,
    idCarrera         INT(11)      NOT NULL,
    modalidad         VARCHAR(100),
    FOREIGN KEY (idProyecto) REFERENCES inv_proyectos(idProyecto) ON DELETE CASCADE,
    FOREIGN KEY (idCarrera)  REFERENCES carreras(idCarrera)       ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE inv_proyectos_dominios (
    idProyectoDominio INT AUTO_INCREMENT PRIMARY KEY,
    idProyecto        INT NOT NULL,
    idDominio         INT NOT NULL,
    FOREIGN KEY (idProyecto) REFERENCES inv_proyectos(idProyecto) ON DELETE CASCADE,
    FOREIGN KEY (idDominio)  REFERENCES inv_dominios(idDominio)   ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Tabla unificada de participantes (docentes y alumnos bajo un mismo modelo)
-- Reemplaza: inv_proyectos_profesores + inv_proyectos_alumnos
-- tipoParticipante discrimina el origen: 'Docente' | 'Alumno' | 'Externo'
CREATE TABLE inv_proyecto_participantes (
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

-- #############################################################################
-- SECCIÓN 3: OBJETIVOS Y ODS
-- #############################################################################

CREATE TABLE inv_objetivos_proyecto (
    idObjetivo    INT          AUTO_INCREMENT PRIMARY KEY,
    idProyecto    INT          NOT NULL,
    esGeneral     TINYINT(1)   NOT NULL DEFAULT 0,
    descripcion   TEXT         NOT NULL,
    orden         INT          DEFAULT 0,
    FOREIGN KEY (idProyecto) REFERENCES inv_proyectos(idProyecto) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE inv_ods (
    idOds     INT          AUTO_INCREMENT PRIMARY KEY,
    eje       VARCHAR(50)  NOT NULL,
    numeroOds INT          NOT NULL UNIQUE,
    titulo    VARCHAR(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- #############################################################################
-- SECCIÓN 4: RECURSOS Y FINANCIAMIENTO
-- #############################################################################

CREATE TABLE inv_presupuesto_items (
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

-- #############################################################################
-- SECCIÓN 5 Y 6: PRODUCTOS E IMPACTOS
-- #############################################################################

CREATE TABLE inv_productos (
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

-- #############################################################################
-- SECCIÓN 7: CRONOGRAMA MODERNO
-- #############################################################################

CREATE TABLE inv_cronograma (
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


-- #############################################################################
-- SECCIÓN 9: MONITOREO Y EJECUCIÓN (SISTEMA MODERNO)
-- #############################################################################

-- Informes de Avance (Mensuales/Trimestrales)
CREATE TABLE inv_informes_avance (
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

-- Evidencias del Informe (Fotos, Listas, Facturas)
CREATE TABLE inv_evidencias (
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

-- Libro Diario de Gastos (Monitoreo Presupuestario)
CREATE TABLE inv_gastos (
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

-- #############################################################################
-- SECCIÓN 10: EVALUACIÓN POR PARES (DOBLE CIEGO)
-- #############################################################################

CREATE TABLE inv_revisiones_pares (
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

-- #############################################################################
-- TRIGGERS PARA UUID
-- #############################################################################

DELIMITER $$
CREATE TRIGGER trg_proyectos_uuid BEFORE INSERT ON inv_proyectos FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_convocatorias_uuid BEFORE INSERT ON inv_convocatorias FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_lineas_uuid BEFORE INSERT ON inv_lineas_investigacion FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_cronograma_uuid BEFORE INSERT ON inv_cronograma FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_infinforme_uuid BEFORE INSERT ON inv_informes_avance FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_evidencia_uuid BEFORE INSERT ON inv_evidencias FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_gasto_uuid BEFORE INSERT ON inv_gastos FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_revisiones_uuid BEFORE INSERT ON inv_revisiones_pares FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_prod_uuid BEFORE INSERT ON inv_cat_tipo_producto FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_evid_cat_uuid BEFORE INSERT ON inv_cat_tipo_evidencia FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_ent_ext_uuid BEFORE INSERT ON inv_entidades_externas FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$

-- Triggers adicionales para asegurar la generación de UUIDs en todo el esquema
CREATE TRIGGER trg_productos_uuid BEFORE INSERT ON inv_productos FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_programas_uuid BEFORE INSERT ON inv_programas FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_dominios_uuid BEFORE INSERT ON inv_dominios FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_sublineas_uuid BEFORE INSERT ON inv_sublineas FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_tipos_inv_uuid BEFORE INSERT ON inv_tipos_investigacion FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_grupos_uuid BEFORE INSERT ON inv_grupos_investigacion FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_pnd_obj_uuid BEFORE INSERT ON inv_pnd_objetivos FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_trazabilidad_uuid BEFORE INSERT ON inv_trazabilidad_proyectos FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
DELIMITER ;

-- #############################################################################
-- #############################################################################
-- MILESTONE: DATOS SEMILLA Y CONFIGURACIÓN BÁSICA (Núcleo V3)
-- #############################################################################
-- #############################################################################

-- Tipos de investigación (exactos del §1 del formulario)
INSERT INTO inv_tipos_investigacion (uuid, nombre, idTipoPadre, activo) VALUES
(UUID(), 'Básica',                  NULL, 1),
(UUID(), 'Aplicada',                NULL, 1),
(UUID(), 'Desarrollo Experimental', NULL, 1);

-- 17 ODS (Agenda 2030 con eje integrado)
INSERT INTO inv_ods (eje, numeroOds, titulo) VALUES
('Personas', 1,  'Fin de la pobreza'), ('Personas', 2,  'Hambre cero'), ('Personas', 3,  'Salud y bienestar'),
('Personas', 4,  'Educación de calidad'), ('Personas', 5,  'Igualdad de género'), ('Planeta', 6,  'Agua limpia y saneamiento'),
('Prosperidad', 7,  'Energía asequible y no contaminante'), ('Prosperidad', 8,  'Trabajo decente y crecimiento económico'),
('Prosperidad', 9,  'Industria, innovación e infraestructura'), ('Prosperidad', 10, 'Reducción de las desigualdades'),
('Planeta', 11, 'Ciudades y comunidades sostenibles'), ('Planeta', 12, 'Producción y consumo responsables'),
('Planeta', 13, 'Acción por el clima'), ('Planeta', 14, 'Vida submarina'), ('Planeta', 15, 'Vida de ecosistemas terrestres'),
('Paz', 16, 'Paz, justicia e instituciones sólidas'), ('Alianzas', 17, 'Alianzas para lograr los objetivos');

-- Índices básicos del núcleo V3
-- Índices básicos del núcleo V3 (Se omiten los índices sobre claves foráneas que InnoDB crea automáticamente)
CREATE INDEX idx_proyectos_estado           ON inv_proyectos(estado);
CREATE INDEX idx_rev_pares_completado       ON inv_revisiones_pares(fechaCompletado);

-- =============================================================================
-- GRUPO K: SEGURIDAD Y METADATA EXCLUSIVA DE INVESTIGACIÓN (DIITRA)
-- Nota: Notificaciones (doc_notificaciones), LOPDP (doc_lopdp_auditoria_datos),
--       Soporte (doc_feedback_reportes), Configuración (doc_config_general) y
--       Firma Única (doc_user_signature_profiles) se definen en 01_sistema_base.sql.
-- =============================================================================

CREATE TABLE inv_usuarios_metadata (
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

-- Los consentimientos LOPDP se gestionan globalmente en SIGAFI (pd_terminos_condiciones y pd_aceptaciones_usuarios).

CREATE TABLE inv_backup_logs (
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

DELIMITER $$
CREATE TRIGGER trg_usermeta_uuid
BEFORE INSERT ON inv_usuarios_metadata FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
CREATE TRIGGER trg_backup_logs_uuid BEFORE INSERT ON inv_backup_logs FOR EACH ROW
BEGIN IF NEW.uuid IS NULL OR NEW.uuid = '' THEN SET NEW.uuid = UUID(); END IF; END$$
DELIMITER ;

CREATE TABLE inv_dispositivos_tokens (
    idToken             INT          AUTO_INCREMENT PRIMARY KEY,
    idUsuario           INT(11)      NOT NULL,
    deviceToken         VARCHAR(512) NOT NULL UNIQUE,
    plataforma          VARCHAR(20)  DEFAULT 'Web', -- Web, iOS, Android
    ultimaSincronizacion TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (idUsuario) REFERENCES usuarios(idUsuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='[MÓVIL] Almacén de tokens para Push Notifications (FCM)';

CREATE TABLE inv_magic_links (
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


-- NÚCLEO: CONFIGURACIÓN DE INDICADORES (CACES/SENESCYT)
-- ADAPTABILIDAD CACES: Los umbrales de cada indicador son ahora campos propios.
-- El ReportsController debe leer umbralCumplido/umbralEnProceso desde aquí,
-- evitando valores quemados en C# que fallan cuando el CACES actualiza sus metas.
CREATE TABLE inv_config_indicadores (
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

-- CIERRE DE SEGURIDAD PARA EL NÚCLEO V3
SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
-- SECCIÓN: CATÁLOGOS INICIALES (SEED DATA)
-- ============================================================

-- Limpieza de catálogos para evitar duplicados en re-ejecución (excluyendo ODS para conservar sus semillas completas)
SET FOREIGN_KEY_CHECKS = 0;
SET SQL_SAFE_UPDATES = 0;

TRUNCATE TABLE inv_rubricas;
TRUNCATE TABLE inv_tipos_convocatoria;
TRUNCATE TABLE inv_tipos_investigacion;
TRUNCATE TABLE inv_lineas_investigacion;
TRUNCATE TABLE inv_programas;
TRUNCATE TABLE inv_dominios;
TRUNCATE TABLE inv_cat_tipo_producto;
TRUNCATE TABLE inv_cat_tipo_evidencia;
TRUNCATE TABLE inv_config_indicadores;
DELETE FROM doc_config_general WHERE id_sistema = @id_sistema_diitra;
TRUNCATE TABLE inv_pnd_objetivos;

SET FOREIGN_KEY_CHECKS = 1;

-- 1. Tipos de Convocatoria
INSERT INTO inv_tipos_convocatoria (nombre, descripcion) VALUES
('Investigación Aplicada', 'Desarrollo de prototipos y soluciones técnicas'),
('Innovación y Transferencia Tecnológica', 'Proyectos orientados a prototipos TRL 4-7, registro SENADI y transferencia a la industria'),
('Retos de Innovación Abierta', 'Desafíos técnicos formulados por empresas o GADs locales'),
('Semilleros', 'Iniciación a la investigación con estudiantes'),
('Vinculación e Investigación', 'Proyectos integrados con la comunidad');

-- 10. Catálogo de Productos (Investigación + Innovación + Transferencia)
INSERT INTO inv_cat_tipo_producto (uuid, nombre, categoria, requiereRegistro) VALUES
(UUID(), 'Artículo Indexado (Scopus/WoS)', 'Académico', 0),
(UUID(), 'Prototipo Funcional / Maqueta Operativa', 'Innovación', 1),
(UUID(), 'Software Registrado ante SENADI', 'Innovación', 1),
(UUID(), 'Modelo de Utilidad Industrial', 'Innovación', 1),
(UUID(), 'Patente de Invención', 'Innovación', 1),
(UUID(), 'Diseño Industrial Registrado', 'Innovación', 1),
(UUID(), 'Libro / Capítulo de Libro', 'Académico', 0),
(UUID(), 'Manual de Transferencia Tecnológica / Guía Operativa', 'Transferencia', 0),
(UUID(), 'Contrato / Acta de Transferencia Tecnológica', 'Transferencia', 1);

-- 11. Catálogo de Evidencias
INSERT INTO inv_cat_tipo_evidencia (uuid, nombre, descripcion) VALUES
(UUID(), 'Fotografía de Prototipo', 'Evidencia visual de avance tecnológico'),
(UUID(), 'Acta de Entrega-Recepción', 'Documento legal de vinculación externa'),
(UUID(), 'Certificado SENADI', 'Registro de propiedad intelectual'),
(UUID(), 'Lista de Asistencia', 'Evidencia de eventos o validación de campo'),
(UUID(), 'Factura / Comprobante', 'Evidencia de ejecución presupuestaria');

-- Configuración General Semilla (DIITRA — id_sistema = @id_sistema_diitra)
INSERT INTO doc_config_general (id_sistema, Clave, Valor, Descripcion) VALUES
(@id_sistema_diitra, 'PeerReview.AutoExtendDeadlines',    'false',              'Indica si se deben extender los plazos de manera automática'),
(@id_sistema_diitra, 'PeerReview.AutoExtendDays',         '7',                  'Días de prórroga automática al expirar plazo'),
(@id_sistema_diitra, 'Backup.AutoSchedule',               '0 2 * * *',          'Frecuencia en formato CRON para el respaldo automático (Ej: todos los días a las 2:00 AM)'),
(@id_sistema_diitra, 'Backup.RetentionDays',              '30',                 'Cantidad de días que se conservarán las copias de seguridad locales'),
(@id_sistema_diitra, 'Backup.CloudBackupEnabled',         'false',              'Indica si se deben subir los respaldos a la nube configurada'),
(@id_sistema_diitra, 'Backup.DestinationPath',            'C:\\diitra_backups\\', 'Ruta local donde se almacenarán temporal o permanentemente los respaldos'),
-- ADAPTABILIDAD SIGAFI: Cambia el id de subcategoría sin recompilar el backend.
-- Si SIGAFI actualiza su estructura, solo actualizar este valor aquí.
-- WorkflowEngineService y CatalogsController deben leer esta clave en lugar del fallback = 7.
(@id_sistema_diitra, 'Sigafi.InvestigacionSubcategoriaId', '7',                 'ID de la subcategoría de INVESTIGACIÓN en la tabla subcategorias_actividades de SIGAFI. Actualizar si SIGAFI reorganiza su catálogo.'),
(@id_sistema_diitra, 'Sigafi.InvestigacionSubcategoriaNombre', 'INVESTIGACION', 'Nombre de búsqueda alternativo de la subcategoría de investigación en SIGAFI (usado si el ID cambia)'),
(@id_sistema_diitra, 'Caces.TrlMinimoInnovacion',          '5',                 'TRL mínimo para que un proyecto cuente como innovación en los indicadores CACES (E3.INNO). Cambiar si el CACES actualiza el umbral.'),
(@id_sistema_diitra, 'Caces.AñoModelo',                    '2024',              'Año del modelo de evaluación CACES vigente. Afecta qué indicadores en inv_config_indicadores se usan en el reporte.'),
(@id_sistema_diitra, 'Workflow.EstadosEditables',          'Borrador,En Corrección', 'Lista CSV de estados en los que un proyecto puede ser editado por su director.'),
(@id_sistema_diitra, 'Caces.RangosEvaluacion',           '[{"label":"Insatisfactorio","max":50,"badgeClass":"text-error bg-error/10 border-error/20"},{"label":"Poco Satisfactorio","max":70,"badgeClass":"text-warning bg-warning/10 border-warning/20"},{"label":"Satisfactorio","max":90,"badgeClass":"text-info bg-info/10 border-info/20"},{"label":"Excelente","max":100,"badgeClass":"text-success bg-success/10 border-success/20"}]', 'Rangos cualitativos y estilos visuales de calificación del CACES.'),
(@id_sistema_diitra, 'DocumentMaintenance.RetentionDays', '1825',              'Cantidad de días de retención legal para evidencias físicas de proyectos de investigación del CACES (por defecto 5 años / 1825 días).'),
(@id_sistema_diitra, 'Theme.GlobalConfigJson', '{"colors":{"primary":"#222c57","secondary":"#c4a857","text":"#1a1a1a","tableHeaderBg":"#222c57","tableHeaderColor":"#ffffff","accent":"#9ad3de"},"typography":{"fontFamily":"\'Calibri\', \'Open Sans\', Arial, sans-serif","baseSize":"10pt","lineHeight":"1.4"},"layout":{"marginTop":"3cm","marginBottom":"2cm","marginLeft":"2cm","marginRight":"2cm","landscapeMarginTop":"1.8cm","landscapeMarginLeft":"1.2cm"},"brand":{"showCoverPage":true,"logoScale":"100%"}}', 'Diseño y branding global institucional (colores, márgenes, tipografía).');

-- 12. Configuración de Indicadores CACES (Modelo 2024-2025)
-- ADAPTABILIDAD: umbralCumplido y umbralEnProceso son ahora campos de BD.
-- El ReportsController debe leer estos valores en lugar de los hardcodeados en C#.
-- Para actualizar metas del CACES: solo hacer UPDATE aquí y reiniciar caché.
INSERT INTO inv_config_indicadores
    (codigoIndicador, nombreIndicador,                            tipoDato,      valorReferencia, umbralCumplido, umbralEnProceso, formulaCalculo,    unidadMedida,                    añoNormativa)
VALUES
-- Indicadores del Reporte de Analíticas (corresponden a los del ReportsController)
('E1.PLAN',  'Alineación con el Plan Nacional de Desarrollo',    'Porcentaje',   80.00,           80.00,          50.00,           'PND_ALIGNMENT',  '% proyectos alineados',         2024),
('E2.PROD',  'Producción Científica del Claustro',               'Porcentaje',   0.50,            100.00,         50.00,           'PROD_RATE',      'publicaciones/investigador',    2024),
('E3.INNO',  'Innovación y Transferencia Tecnológica',           'Porcentaje',   15.00,           15.00,          7.50,            'INNOVATION_PCT', '% proyectos con TRL>=5',        2024),
('E4.STUD',  'Vinculación Formativa (Semilleros)',               'Porcentaje',   30.00,           30.00,          15.00,           'STUDENT_LINK',   '% proyectos con estudiantes',   2024),
('E5.BUDG',  'Ejecución Presupuestaria',                         'Porcentaje',   75.00,           75.00,          40.00,           'BUDGET_EXEC',    '% presupuesto ejecutado',       2024),
-- Indicadores operativos de catálogo
('I+D-1',   'Proyectos de I+D ejecutados por docentes',          'Cantidad',      NULL,            NULL,           NULL,            NULL,             'proyectos',                     2024),
('I+D-2',   'Participación de estudiantes en proyectos',         'Porcentaje',    NULL,            NULL,           NULL,            NULL,             '% proyectos',                   2024),
('PUB-1',   'Artículos en revistas indexadas',                   'Cantidad',      NULL,            NULL,           NULL,            NULL,             'artículos',                     2024),
('INN-1',   'Prototipos y transferencia tecnológica',            'Cantidad',      NULL,            NULL,           NULL,            NULL,             'prototipos',                    2024),
('IP-1',    'Registros de Propiedad Intelectual',                'Cantidad',      NULL,            NULL,           NULL,            NULL,             'registros SENADI',              2024);

-- 3. Líneas de Investigación (Base IST)
INSERT INTO inv_lineas_investigacion (idLinea, uuid, codigoLinea, nombreLinea, descripcion, activo) VALUES
(1, UUID(), 'LIN-SOFT', 'Innovación Tecnológica y Desarrollo de Software', 'Desarrollo de aplicaciones, IA y sistemas embebidos.', 1),
(2, UUID(), 'LIN-ADM', 'Gestión Administrativa, Comercial y Productividad', 'Optimización de procesos administrativos, financieros y de talento humano.', 1),
(3, UUID(), 'LIN-RED', 'Redes, Ciberseguridad y Telecomunicaciones', 'Infraestructura, seguridad de la información y conectividad.', 1),
(4, UUID(), 'LIN-ENE', 'Electrónica, Energías Renovables y Eficiencia Energética', 'Sostenibilidad, matrices energéticas alternativas y automatización de procesos.', 1),
(5, UUID(), 'LIN-EDU', 'Tecnologías de la Información y Comunicación Aplicadas a la Educación', 'Plataformas de e-learning, recursos didácticos interactivos y tecnologías emergentes.', 1),
(6, UUID(), 'LIN-GAS', 'Gastronomía, Patrimonio Alimentario e Innovación Culinaria', 'Investigación bromatológica, técnicas culinarias ancestrales y rescate de la soberanía alimentaria.', 1),
(7, UUID(), 'LIN-MKT', 'Marketing Digital, Comercio Electrónico y Desarrollo Empresarial para MIPYMES', 'Estrategias de posicionamiento digital y reactivación comercial de emprendimientos.', 1);

-- 4. Rúbricas de Evaluación (Base con criterios integrados en JSON)
INSERT INTO inv_rubricas (idRubrica, nombre, descripcion, version, activo, criterios_json) VALUES
(1, 'Rúbrica Estándar de Proyectos 2026', 'Evaluación basada en pertinencia, metodología y resultados esperados.', '1.0', 1,
 '[
   {"IdCriterio":1,"Nombre":"Pertinencia Científica y Social","Descripcion":"Vinculación con las líneas del IST Traversari y necesidades de desarrollo local en Quito.","PesoPorcentaje":25.00,"Orden":1},
   {"IdCriterio":2,"Nombre":"Metodología y Rigor Científico","Descripcion":"Claridad metodológica, hipótesis, y coherencia en el diseño de experimentación.","PesoPorcentaje":25.00,"Orden":2},
   {"IdCriterio":3,"Nombre":"Viabilidad y Presupuesto","Descripcion":"Coherencia de costos y recursos financieros y cronograma Gantt factible.","PesoPorcentaje":25.00,"Orden":3},
   {"IdCriterio":4,"Nombre":"Impacto Social y Tecnológico","Descripcion":"Potencial de transferencia tecnológica, fomento de semilleros y aportes a indicadores CACES.","PesoPorcentaje":25.00,"Orden":4}
 ]');

-- 5. Tipos de Investigación (Catálogo CACES / SENESCYT con jerarquía)
-- idTipoPadre permite anidar 'Básica Pura' y 'Básica Orientada' bajo 'Básica' (idTipo = 1)
INSERT INTO inv_tipos_investigacion (idTipo, uuid, nombre, idTipoPadre, activo) VALUES
(1, UUID(), 'Básica', NULL, 1),
(2, UUID(), 'Aplicada', NULL, 1),
(3, UUID(), 'Desarrollo Experimental', NULL, 1),
(4, UUID(), 'Básica Pura', 1, 1),
(5, UUID(), 'Básica Orientada', 1, 1)
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), idTipoPadre = VALUES(idTipoPadre), activo = VALUES(activo);

-- 6. ODS (Se conservan los 17 ODS de la ONU y sus 5 ejes definidos al inicio del script)

-- 7. Programas de Investigación (Catálogo Oficial ISTPET)
INSERT INTO inv_programas (uuid, nombre, activo) VALUES
(UUID(), 'Programa de Investigación en Contabilidad y Asesoría Tributaria', 1),
(UUID(), 'Programa de Investigación en Desarrollo de Software', 1),
(UUID(), 'Programa de Investigación en Diseño Gráfico', 1),
(UUID(), 'Programa de Investigación en Educación', 1),
(UUID(), 'Programa de Investigación en Entrenamiento Deportivo', 1),
(UUID(), 'Programa de Investigación en Gastronomía', 1),
(UUID(), 'Programa de Investigación en Marketing y Comercio', 1),
(UUID(), 'Programa de Investigación en Mecánica Automotriz', 1),
(UUID(), 'Programa de Investigación en Redes y Telecomunicaciones', 1),
(UUID(), 'Programa de Investigación en Electrónica', 1),
(UUID(), 'Programa de Investigación en Talento Humano', 1);

-- 8. Dominios Académicos
INSERT INTO inv_dominios (uuid, nombre, activo) VALUES
(UUID(), 'Tecnologías de la Información y Comunicación', 1),
(UUID(), 'Energía y Producción Industrial', 1),
(UUID(), 'Gestión Empresarial y Servicios', 1);

-- 9. Objetivos del Plan Nacional de Desarrollo (Ecuador 2024-2025)
INSERT INTO inv_pnd_objetivos (uuid, codigo, nombre, descripcion) VALUES
(UUID(), 'PND-OBJ-1', 'Productividad y Competitividad', 'Incrementar la productividad y competitividad en los sectores agrícola, industrial y de servicios.'),
(UUID(), 'PND-OBJ-2', 'Desarrollo Tecnológico', 'Fomentar la generación de conocimiento, el desarrollo científico y la innovación tecnológica.'),
(UUID(), 'PND-OBJ-3', 'Educación de Calidad', 'Garantizar el acceso, permanencia y calidad de la educación superior tecnológica.'),
(UUID(), 'PND-OBJ-4', 'Gestión Ambiental', 'Promover la gestión integral de los recursos naturales y la adaptación al cambio climático.'),
(UUID(), 'PND-OBJ-5', 'Empleo y Emprendimiento', 'Fomentar la generación de empleo digno y el fortalecimiento del ecosistema emprendedor.');

-- #############################################################################
-- SECCIÓN: PLATAFORMA COMPARTIDA (Document Engine, Firmas y CoWork)
-- Nota: doc_document_templates, doc_documentos_instancias, doc_documentos_firmas,
--       doc_document_audit, doc_cowork_documentos, doc_cowork_sesiones,
--       doc_cowork_updates, doc_documentos_secciones_metadata y
--       doc_collaboration_comments se definen en 01_sistema_base.sql (id_sistema = 10).
-- #############################################################################

-- =============================================================================
-- SECCIÓN: DIITRA Workflow Engine — Configuración de Estados
-- =============================================================================

-- =============================================================================
-- MOTOR DE FLUJOS ADAPTABLE AL CACES
-- Esta tabla es la ÚNICA fuente de verdad para el comportamiento de cada estado.
-- Para agregar un nuevo estado normativo (ej: 'Pre-aprobado'), solo insertar aquí.
-- Para cambiar qué estados cuentan para carga horaria o informes, solo hacer
-- UPDATE aquí — sin redesplegar el backend.
-- =============================================================================
CREATE TABLE inv_config_workflow (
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
-- SEED: Ciclo de vida completo del proyecto CACES
-- contabilizaCargaHoraria: 1 para estados activos (bloquea horas en SIGAFI)
-- permiteInformesAvance:   1 solo en 'En Ejecución'
-- permiteRegistroEgresos:  1 solo en 'En Ejecución'
-- esEstadoFinal:           1 para Finalizado, Rechazado, Anulado, Inconcluso
-- =============================================================================
--                                                                          contabiliza  permiteInf  permiteEgr  permCap  esFinal   etiqueta              color
INSERT INTO inv_config_workflow
    (estadoOrigen,    estadoDestino,    rolRequerido,   requiereObservacion, contabilizaCargaHoraria, permiteInformesAvance, permiteRegistroEgresos, permiteGastosCapital, esEstadoFinal, etiquetaUi,      colorHex, activo)
VALUES
-- Flujo principal de postulación
('Borrador',         'Enviado',         NULL,             0,                   0,                       0,                     0,                      0,                    0,             'Enviado',        '#3B82F6', 1),
('Enviado',          'En Revisión',     'DIITRA_ADMIN',   0,                   1,                       0,                     0,                      0,                    0,             'En Revisión',    '#F59E0B', 1),
('Enviado',          'En Corrección',   'DIITRA_ADMIN',   1,                   0,                       0,                     0,                      0,                    0,             'En Corrección',  '#F97316', 1),
('En Revisión',      'Aprobado',        'DIITRA_ADMIN',   1,                   1,                       0,                     0,                      0,                    0,             'Aprobado',       '#10B981', 1),
('En Revisión',      'Rechazado',       'DIITRA_ADMIN',   1,                   0,                       0,                     0,                      0,                    1,             'Rechazado',      '#EF4444', 1),
('En Revisión',      'En Corrección',   'DIITRA_ADMIN',   1,                   0,                       0,                     0,                      0,                    0,             'En Corrección',  '#F97316', 1),
('En Corrección',    'Enviado',         NULL,             0,                   0,                       0,                     0,                      0,                    0,             'Enviado',        '#3B82F6', 1),
-- Paso a ejecución (transición post-arbitraje)
('Aprobado',         'En Ejecución',    'DIITRA_ADMIN',   0,                   1,                       1,                     1,                      1,                    0,             'En Ejecución',   '#8B5CF6', 1),
-- Cierre del proyecto
('En Ejecución',     'Finalizado',      'DIITRA_ADMIN',   1,                   0,                       0,                     0,                      0,                    1,             'Finalizado',     '#059669', 1),
('En Ejecución',     'Inconcluso',      'DIITRA_ADMIN',   1,                   0,                       0,                     0,                      0,                    1,             'Inconcluso',     '#6B7280', 1),
-- Anulación desde cualquier estado pre-ejecución
('Borrador',         'Anulado',         'DIITRA_ADMIN',   1,                   0,                       0,                     0,                      0,                    1,             'Anulado',        '#94A3B8', 1),
('Enviado',          'Anulado',         'DIITRA_ADMIN',   1,                   0,                       0,                     0,                      0,                    1,             'Anulado',        '#94A3B8', 1),
('En Revisión',      'Anulado',         'DIITRA_ADMIN',   1,                   0,                       0,                     0,                      0,                    1,             'Anulado',        '#94A3B8', 1);

-- Nota: doc_documentos_secciones_metadata y doc_collaboration_comments se definen en 01_sistema_base.sql.

-- =============================================================================
-- SEMILLAS: MOTOR DE CORREOS PERSONALIZADO (DIITRA -> doc_email_templates, id_sistema = @id_sistema_diitra)
-- =============================================================================

DELETE FROM doc_email_templates WHERE id_sistema = @id_sistema_diitra;

-- Plantilla 1: Proyecto Inconcluso Disponible para Adopción
INSERT INTO doc_email_templates (id_sistema, uuid, codigo, nombre, descripcion, asunto, cuerpoHtml, activo) VALUES
(
    @id_sistema_diitra,
    UUID(),
    'PROYECTO_INCONCLUSO_DISPONIBLE',
    'Proyecto Inconcluso Disponible para Adopción',
    'Notificación a docentes sobre proyectos que quedaron inconclusos y están disponibles para adopción.',
    'DIITRA: Oportunidad de Adopción de Proyecto - [[proyecto_titulo]]',
    '<div style="font-family: system-ui, -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, Oxygen, Ubuntu, Cantarell, \'Open Sans\', \'Helvetica Neue\', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 8px; background-color: #ffffff;">
        <div style="text-align: center; margin-bottom: 24px; border-bottom: 1px solid #f0f0f0; padding-bottom: 16px;">
            <h1 style="color: #000000; font-size: 20px; font-weight: 700; margin: 0; text-transform: uppercase; letter-spacing: -0.05em;">DIITRA</h1>
            <p style="color: #666666; font-size: 11px; font-weight: 500; margin: 4px 0 0 0; text-transform: uppercase; letter-spacing: 0.15em;">Departamento de Investigación e Innovación Traversari</p>
        </div>

        <h2 style="color: #111111; font-size: 16px; font-weight: 600; line-height: 1.4; margin-top: 0;">Estimado/a Docente Investigador/a,</h2>

        <p style="color: #444444; font-size: 14px; line-height: 1.6; margin-bottom: 20px;">
            El Administrador del sistema DIITRA ha marcado un proyecto de investigación institucional como <strong>Inconcluso y Disponible para Adopción</strong>. Esta es una excelente oportunidad para asumir la dirección y continuar con su desarrollo bajo el marco normativo de la SENESCYT y el CACES.
        </p>

        <div style="background-color: #fafafa; border: 1px solid #eaeaea; border-radius: 6px; padding: 16px; margin-bottom: 24px;">
            <h3 style="color: #111111; font-size: 13px; font-weight: 700; margin-top: 0; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.05em;">Detalles del Proyecto</h3>
            <table style="width: 100%; font-size: 13px; border-collapse: collapse; color: #333333;">
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600; width: 120px;">Código:</td><td style="padding: 8px 0;">[[proyecto_codigo]]</td></tr>
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600;">Título:</td><td style="padding: 8px 0;">[[proyecto_titulo]]</td></tr>
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600;">Línea:</td><td style="padding: 8px 0;">[[linea_investigacion]]</td></tr>
                <tr><td style="padding: 8px 0; font-weight: 600; vertical-align: top;">Descripción:</td><td style="padding: 8px 0; line-height: 1.5;">[[proyecto_descripcion]]</td></tr>
            </table>
        </div>

        <div style="text-align: center; margin-bottom: 30px;">
            <a href="[[sistema_url]]/investigacion/adopcion" style="display: inline-block; background-color: #000000; color: #ffffff; text-decoration: none; padding: 12px 24px; font-size: 13px; font-weight: 600; border-radius: 6px; text-transform: uppercase; letter-spacing: 0.05em;">Ver Proyecto y Postular Adopción</a>
        </div>

        <p style="color: #666666; font-size: 12px; line-height: 1.6; margin-bottom: 24px;">
            Si tiene alguna duda sobre la carga horaria requerida o los entregables comprometidos ante el CACES, por favor póngase en contacto con el Director de Investigación.
        </p>

        <div style="border-top: 1px solid #eaeaea; padding-top: 16px; text-align: center; font-size: 11px; color: #888888; line-height: 1.5;">
            <p style="margin: 0 0 4px 0;">DIITRA — [[institucion_nombre]]</p>
            <p style="margin: 0 0 12px 0;">Quito, Ecuador</p>
            <p style="margin: 0; font-size: 10px; color: #aaaaaa;">Este es un correo automático generado por el sistema. Por favor no responda directamente.</p>
        </div>
    </div>',
    1
);

-- Plantilla 2: Nueva Convocatoria Abierta
INSERT INTO doc_email_templates (id_sistema, uuid, codigo, nombre, descripcion, asunto, cuerpoHtml, activo) VALUES
(
    @id_sistema_diitra,
    UUID(),
    'NUEVA_CONVOCATORIA',
    'Apertura de Nueva Convocatoria de Proyectos',
    'Notificación a docentes sobre el lanzamiento de una nueva convocatoria oficial para postulación de proyectos.',
    'DIITRA: Apertura de Convocatoria Oficial - [[convocatoria_titulo]]',
    '<div style="font-family: system-ui, -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, Oxygen, Ubuntu, Cantarell, \'Open Sans\', \'Helvetica Neue\', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 8px; background-color: #ffffff;">
        <div style="text-align: center; margin-bottom: 24px; border-bottom: 1px solid #f0f0f0; padding-bottom: 16px;">
            <h1 style="color: #000000; font-size: 20px; font-weight: 700; margin: 0; text-transform: uppercase; letter-spacing: -0.05em;">DIITRA</h1>
            <p style="color: #666666; font-size: 11px; font-weight: 500; margin: 4px 0 0 0; text-transform: uppercase; letter-spacing: 0.15em;">Departamento de Investigación e Innovación Traversari</p>
        </div>

        <h2 style="color: #111111; font-size: 16px; font-weight: 600; line-height: 1.4; margin-top: 0;">Estimado/a Docente Investigador/a,</h2>

        <p style="color: #444444; font-size: 14px; line-height: 1.6; margin-bottom: 20px;">
            Nos complace informar que el Departamento de Investigación e Innovación ha abierto oficialmente la convocatoria <strong>[[convocatoria_titulo]]</strong> para el periodo académico vigente. Le invitamos a postular sus propuestas de investigación aplicada e innovación tecnológica.
        </p>

        <div style="background-color: #fafafa; border: 1px solid #eaeaea; border-radius: 6px; padding: 16px; margin-bottom: 24px;">
            <h3 style="color: #111111; font-size: 13px; font-weight: 700; margin-top: 0; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.05em;">Información de la Convocatoria</h3>
            <table style="width: 100%; font-size: 13px; border-collapse: collapse; color: #333333;">
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600; width: 150px;">Código:</td><td style="padding: 8px 0;">[[convocatoria_codigo]]</td></tr>
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600;">Título:</td><td style="padding: 8px 0;">[[convocatoria_titulo]]</td></tr>
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600;">Fecha de Apertura:</td><td style="padding: 8px 0;">[[convocatoria_apertura]]</td></tr>
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600;">Fecha de Cierre:</td><td style="padding: 8px 0; color: #d9534f; font-weight: 700;">[[convocatoria_cierre]]</td></tr>
                <tr><td style="padding: 8px 0; font-weight: 600;">Monto Máx. Proyecto:</td><td style="padding: 8px 0;">[[convocatoria_monto_maximo]]</td></tr>
            </table>
        </div>

        <div style="text-align: center; margin-bottom: 30px;">
            <a href="[[sistema_url]]/investigacion/convocatorias" style="display: inline-block; background-color: #000000; color: #ffffff; text-decoration: none; padding: 12px 24px; font-size: 13px; font-weight: 600; border-radius: 6px; text-transform: uppercase; letter-spacing: 0.05em;">Postular Propuesta</a>
        </div>

        <p style="color: #666666; font-size: 12px; line-height: 1.6; margin-bottom: 24px;">
            Las propuestas y toda la documentación requerida (protocolo, cronograma Gantt y presupuesto estructurado) deben ser cargadas antes de la fecha de cierre.
        </p>

        <div style="border-top: 1px solid #eaeaea; padding-top: 16px; text-align: center; font-size: 11px; color: #888888; line-height: 1.5;">
            <p style="margin: 0 0 4px 0;">DIITRA — [[institucion_nombre]]</p>
            <p style="margin: 0 0 12px 0;">Quito, Ecuador</p>
            <p style="margin: 0; font-size: 10px; color: #aaaaaa;">Este es un correo automático generado por el sistema. Por favor no responda directamente.</p>
        </div>
    </div>',
    1
);

-- Plantilla 3: Proyecto Postulado con Éxito
INSERT INTO doc_email_templates (id_sistema, uuid, codigo, nombre, descripcion, asunto, cuerpoHtml, activo) VALUES
(
    @id_sistema_diitra,
    UUID(),
    'PROYECTO_POSTULADO',
    'Confirmación de Postulación de Proyecto',
    'Acuse de recibo enviado al docente director cuando finaliza la postulación digital de su protocolo.',
    'DIITRA: Postulación de Proyecto Recibida - [[proyecto_titulo]]',
    '<div style="font-family: system-ui, -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, Oxygen, Ubuntu, Cantarell, \'Open Sans\', \'Helvetica Neue\', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 8px; background-color: #ffffff;">
        <div style="text-align: center; margin-bottom: 24px; border-bottom: 1px solid #f0f0f0; padding-bottom: 16px;">
            <h1 style="color: #000000; font-size: 20px; font-weight: 700; margin: 0; text-transform: uppercase; letter-spacing: -0.05em;">DIITRA</h1>
            <p style="color: #666666; font-size: 11px; font-weight: 500; margin: 4px 0 0 0; text-transform: uppercase; letter-spacing: 0.15em;">Departamento de Investigación e Innovación Traversari</p>
        </div>

        <h2 style="color: #111111; font-size: 16px; font-weight: 600; line-height: 1.4; margin-top: 0;">Estimado/a [[proyecto_director]],</h2>

        <p style="color: #444444; font-size: 14px; line-height: 1.6; margin-bottom: 20px;">
            Confirmamos que su propuesta titulada <strong>[[proyecto_titulo]]</strong> ha sido postulada exitosamente en el sistema DIITRA. El proyecto ha sido registrado con el estado <strong>[[proyecto_estado]]</strong> y entra formalmente al flujo de evaluación por pares.
        </p>

        <div style="background-color: #fafafa; border: 1px solid #eaeaea; border-radius: 6px; padding: 16px; margin-bottom: 24px;">
            <h3 style="color: #111111; font-size: 13px; font-weight: 700; margin-top: 0; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.05em;">Resumen del Registro</h3>
            <table style="width: 100%; font-size: 13px; border-collapse: collapse; color: #333333;">
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600; width: 120px;">Código Temporal:</td><td style="padding: 8px 0;">[[proyecto_codigo]]</td></tr>
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600;">Título:</td><td style="padding: 8px 0;">[[proyecto_titulo]]</td></tr>
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600;">Línea:</td><td style="padding: 8px 0;">[[linea_investigacion]]</td></tr>
                <tr><td style="padding: 8px 0; font-weight: 600;">Director:</td><td style="padding: 8px 0;">[[proyecto_director]]</td></tr>
            </table>
        </div>

        <div style="text-align: center; margin-bottom: 30px;">
            <a href="[[proyecto_workspace_url]]" style="display: inline-block; background-color: #000000; color: #ffffff; text-decoration: none; padding: 12px 24px; font-size: 13px; font-weight: 600; border-radius: 6px; text-transform: uppercase; letter-spacing: 0.05em;">Ver Workspace del Proyecto</a>
        </div>

        <p style="color: #666666; font-size: 12px; line-height: 1.6; margin-bottom: 24px;">
            Adjunto a este correo encontrará la Ficha del Protocolo de Investigación generada de forma automatizada por el sistema para sus archivos. Se le notificará tan pronto como el panel de revisores emita los dictámenes correspondientes.
        </p>

        <div style="border-top: 1px solid #eaeaea; padding-top: 16px; text-align: center; font-size: 11px; color: #888888; line-height: 1.5;">
            <p style="margin: 0 0 4px 0;">DIITRA — [[institucion_nombre]]</p>
            <p style="margin: 0 0 12px 0;">Quito, Ecuador</p>
            <p style="margin: 0; font-size: 10px; color: #aaaaaa;">Este es un correo automático generado por el sistema. Por favor no responda directamente.</p>
        </div>
    </div>',
    1
);

-- Plantilla 4: Asignación de Arbitraje (Revisor Par Ciego)
INSERT INTO doc_email_templates (id_sistema, uuid, codigo, nombre, descripcion, asunto, cuerpoHtml, activo) VALUES
(
    @id_sistema_diitra,
    UUID(),
    'ASIGNACION_REVISOR',
    'Asignación de Evaluación por Pares',
    'Invitación al revisor (interno o externo) para evaluar una propuesta de investigación de manera anónima (doble ciego).',
    'DIITRA: Solicitud de Evaluación por Pares Doble Ciego',
    '<div style="font-family: system-ui, -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, Oxygen, Ubuntu, Cantarell, \'Open Sans\', \'Helvetica Neue\', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 8px; background-color: #ffffff;">
        <div style="text-align: center; margin-bottom: 24px; border-bottom: 1px solid #f0f0f0; padding-bottom: 16px;">
            <h1 style="color: #000000; font-size: 20px; font-weight: 700; margin: 0; text-transform: uppercase; letter-spacing: -0.05em;">DIITRA</h1>
            <p style="color: #666666; font-size: 11px; font-weight: 500; margin: 4px 0 0 0; text-transform: uppercase; letter-spacing: 0.15em;">Departamento de Investigación e Innovación Traversari</p>
        </div>

        <h2 style="color: #111111; font-size: 16px; font-weight: 600; line-height: 1.4; margin-top: 0;">Estimado/a Revisor/a [[revisor_nombre]],</h2>

        <p style="color: #444444; font-size: 14px; line-height: 1.6; margin-bottom: 20px;">
            De conformidad con el Reglamento de Régimen Académico y los procesos de aseguramiento de calidad institucional, el Departamento de Investigación le ha designado como **Evaluador/a Par** del proyecto de investigación adjunto.
        </p>

        <div style="background-color: #fafafa; border: 1px solid #eaeaea; border-radius: 6px; padding: 16px; margin-bottom: 24px;">
            <h3 style="color: #111111; font-size: 13px; font-weight: 700; margin-top: 0; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.05em;">Detalles del Arbitraje</h3>
            <table style="width: 100%; font-size: 13px; border-collapse: collapse; color: #333333;">
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600; width: 140px;">Título del Proyecto:</td><td style="padding: 8px 0;">[[proyecto_titulo]]</td></tr>
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600;">Fecha de Asignación:</td><td style="padding: 8px 0;">[[fecha_postulacion]]</td></tr>
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600;">Fecha Límite:</td><td style="padding: 8px 0; color: #d9534f; font-weight: 700;">[[peer_review_fecha_limite]]</td></tr>
                <tr><td style="padding: 8px 0; font-weight: 600;">Modalidad:</td><td style="padding: 8px 0;">[[peer_review_anonimo]]</td></tr>
            </table>
        </div>

        <div style="text-align: center; margin-bottom: 30px;">
            <a href="[[sistema_url]]/evaluacion/revisar/[[revisor_email]]" style="display: inline-block; background-color: #000000; color: #ffffff; text-decoration: none; padding: 12px 24px; font-size: 13px; font-weight: 600; border-radius: 6px; text-transform: uppercase; letter-spacing: 0.05em;">Llenar Rúbrica de Evaluación</a>
        </div>

        <p style="color: #666666; font-size: 12px; line-height: 1.6; margin-bottom: 24px;">
            Para garantizar la objetividad del arbitraje, se solicita mantener la reserva y anonimato respecto a los autores. El protocolo anonimizado está adjunto en este mensaje.
        </p>

        <div style="border-top: 1px solid #eaeaea; padding-top: 16px; text-align: center; font-size: 11px; color: #888888; line-height: 1.5;">
            <p style="margin: 0 0 4px 0;">DIITRA — [[institucion_nombre]]</p>
            <p style="margin: 0 0 12px 0;">Quito, Ecuador</p>
            <p style="margin: 0; font-size: 10px; color: #aaaaaa;">Este es un correo automático generado por el sistema. Por favor no responda directamente.</p>
        </div>
    </div>',
    1
);

-- Plantilla 5: Dictamen de Evaluación Final Disponible
INSERT INTO doc_email_templates (id_sistema, uuid, codigo, nombre, descripcion, asunto, cuerpoHtml, activo) VALUES
(
    @id_sistema_diitra,
    UUID(),
    'DICTAMEN_DISPONIBLE',
    'Dictamen Final de Evaluación de Proyecto',
    'Notificación formal enviada al docente director cuando se consolida la evaluación por pares y el director emite la aprobación.',
    'DIITRA: Dictamen de Evaluación Oficial - [[proyecto_titulo]]',
    '<div style="font-family: system-ui, -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, Oxygen, Ubuntu, Cantarell, \'Open Sans\', \'Helvetica Neue\', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 8px; background-color: #ffffff;">
        <div style="text-align: center; margin-bottom: 24px; border-bottom: 1px solid #f0f0f0; padding-bottom: 16px;">
            <h1 style="color: #000000; font-size: 20px; font-weight: 700; margin: 0; text-transform: uppercase; letter-spacing: -0.05em;">DIITRA</h1>
            <p style="color: #666666; font-size: 11px; font-weight: 500; margin: 4px 0 0 0; text-transform: uppercase; letter-spacing: 0.15em;">Departamento de Investigación e Innovación Traversari</p>
        </div>

        <h2 style="color: #111111; font-size: 16px; font-weight: 600; line-height: 1.4; margin-top: 0;">Estimado/a [[proyecto_director]],</h2>

        <p style="color: #444444; font-size: 14px; line-height: 1.6; margin-bottom: 20px;">
            El proceso de evaluación por pares ciegos para su proyecto **[[proyecto_titulo]]** ha concluido oficialmente. Nos complace comunicarle el dictamen final emitido por la comisión académica.
        </p>

        <div style="background-color: #fafafa; border: 1px solid #eaeaea; border-radius: 6px; padding: 16px; margin-bottom: 24px;">
            <h3 style="color: #111111; font-size: 13px; font-weight: 700; margin-top: 0; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.05em;">Dictamen de Arbitraje</h3>
            <table style="width: 100%; font-size: 13px; border-collapse: collapse; color: #333333;">
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600; width: 140px;">Título del Proyecto:</td><td style="padding: 8px 0;">[[proyecto_titulo]]</td></tr>
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600;">Calificación Final:</td><td style="padding: 8px 0; font-weight: 700;">[[peer_review_puntaje]]/100</td></tr>
                <tr style="border-bottom: 1px solid #f0f0f0;"><td style="padding: 8px 0; font-weight: 600;">Resultado:</td><td style="padding: 8px 0; text-transform: uppercase; font-weight: 700; color: #5cb85c;">[[peer_review_dictamen]]</td></tr>
                <tr><td style="padding: 8px 0; font-weight: 600; vertical-align: top;">Observaciones:</td><td style="padding: 8px 0; line-height: 1.5;">[[peer_review_observaciones]]</td></tr>
            </table>
        </div>

        <p style="color: #666666; font-size: 12px; line-height: 1.6; margin-bottom: 24px;">
            Adjunto a este correo encontrará el **Acta de Dictamen de Arbitraje CACES**, debidamente **firmada de forma electrónica** por la Dirección de Investigación de Traversari. Este documento sirve como constancia oficial para fines de acreditación institucional.
        </p>

        <div style="border-top: 1px solid #eaeaea; padding-top: 16px; text-align: center; font-size: 11px; color: #888888; line-height: 1.5;">
            <p style="margin: 0 0 4px 0;">DIITRA — [[institucion_nombre]]</p>
            <p style="margin: 0 0 12px 0;">Quito, Ecuador</p>
            <p style="margin: 0; font-size: 10px; color: #aaaaaa;">Este es un correo automático generado por el sistema. Por favor no responda directamente.</p>
        </div>
    </div>',
    1
);

-- Plantilla 6: Alerta de Vencimiento de Hito de Cronograma (Autómata Scheduler)
INSERT INTO doc_email_templates (id_sistema, uuid, codigo, nombre, descripcion, asunto, cuerpoHtml, activo) VALUES
(
    @id_sistema_diitra,
    UUID(),
    'ALERTA_HITO_VENCIMIENTO',
    'Alerta de Vencimiento de Hito de Cronograma',
    'Recordatorio automatizado enviado al docente director cuando se acerca la fecha límite de entrega de evidencias en su cronograma Gantt.',
    'DIITRA Alerta: Vencimiento de Hito Próximo - [[nombre_hito]]',
    '<div style="font-family: system-ui, -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, Oxygen, Ubuntu, Cantarell, \'Open Sans\', \'Helvetica Neue\', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eaeaea; border-radius: 8px; background-color: #ffffff;">
        <div style="text-align: center; margin-bottom: 24px; border-bottom: 1px solid #f0f0f0; padding-bottom: 16px;">
            <h1 style="color: #d9534f; font-size: 20px; font-weight: 700; margin: 0; text-transform: uppercase; letter-spacing: -0.05em;">DIITRA ALERTA</h1>
            <p style="color: #666666; font-size: 11px; font-weight: 500; margin: 4px 0 0 0; text-transform: uppercase; letter-spacing: 0.15em;">Departamento de Investigación e Innovación Traversari</p>
        </div>

        <h2 style="color: #111111; font-size: 16px; font-weight: 600; line-height: 1.4; margin-top: 0;">Estimado/a Docente Director/a,</h2>

        <p style="color: #444444; font-size: 14px; line-height: 1.6; margin-bottom: 20px;">
            Le recordamos que de acuerdo al cronograma Gantt aprobado para su proyecto, se aproxima el vencimiento de una actividad crítica que requiere la entrega de evidencias documentales (CACES Compliance).
        </p>

        <div style="background-color: #fdf7f7; border: 1px solid #eed3d2; border-radius: 6px; padding: 16px; margin-bottom: 24px;">
            <h3 style="color: #a94442; font-size: 13px; font-weight: 700; margin-top: 0; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.05em;">Detalles del Hito Próximo a Vencer</h3>
            <table style="width: 100%; font-size: 13px; border-collapse: collapse; color: #333333;">
                <tr style="border-bottom: 1px solid #eed3d2;"><td style="padding: 8px 0; font-weight: 600; width: 140px; color: #a94442;">Hito/Tarea:</td><td style="padding: 8px 0; font-weight: 600;">[[nombre_hito]]</td></tr>
                <tr style="border-bottom: 1px solid #eed3d2;"><td style="padding: 8px 0; font-weight: 600; color: #a94442;">Proyecto:</td><td style="padding: 8px 0;">[[proyecto_titulo]]</td></tr>
                <tr><td style="padding: 8px 0; font-weight: 600; color: #a94442;">Fecha Límite:</td><td style="padding: 8px 0; color: #d9534f; font-weight: 700;">[[fecha_limite]]</td></tr>
            </table>
        </div>

        <div style="text-align: center; margin-bottom: 30px;">
            <a href="[[sistema_url]]/investigacion/proyectos/workspace" style="display: inline-block; background-color: #d9534f; color: #ffffff; text-decoration: none; padding: 12px 24px; font-size: 13px; font-weight: 600; border-radius: 6px; text-transform: uppercase; letter-spacing: 0.05em;">Subir Evidencias / Informe</a>
        </div>

        <p style="color: #666666; font-size: 12px; line-height: 1.6; margin-bottom: 24px;">
            Evite retrasos que comprometan el cumplimiento del proyecto. Si requiere reprogramar este hito por causas justificadas, por favor solicite una extensión al Director de Investigación en el portal CoWork.
        </p>

        <div style="border-top: 1px solid #eaeaea; padding-top: 16px; text-align: center; font-size: 11px; color: #888888; line-height: 1.5;">
            <p style="margin: 0 0 4px 0;">DIITRA — [[institucion_nombre]]</p>
            <p style="margin: 0 0 12px 0;">Quito, Ecuador</p>
            <p style="margin: 0; font-size: 10px; color: #aaaaaa;">Este es un correo automático generado por el sistema. Por favor no responda directamente.</p>
        </div>
    </div>',
    1
);

-- #############################################################################
-- MÓDULO: CALENDARIO INTEGRADO DIITRA
-- #############################################################################
-- Arquitectura: Semi-acoplada. Esta sección añade SOLO la tabla de hitos
-- normativos editables (fuente de datos propia del calendario).
-- El resto de eventos se agregan dinámicamente a través de la vista
-- v_calendario_eventos, que consolida las fuentes ya existentes en el
-- esquema (convocatorias, proyectos, informes de avance, peer reviews).
--
-- ADAPTABILIDAD CACES: Cuando el CACES actualiza plazos o ventanas
-- de autoevaluación, el Admin solo hace INSERT/UPDATE en
-- inv_calendario_eventos_normativos desde /parametros-normativos.
-- No se requiere redespliegue del backend.
-- #############################################################################

-- Nota: doc_calendario_eventos_normativos y doc_calendario_alertas_enviadas se definen en 01_sistema_base.sql.
--       La vista agregadora única v_inv_calendario_eventos se define tras las semillas de calendario.

-- =============================================================================
-- SEMILLAS: Eventos Normativos CACES 2025-2026 (referencia inicial)
-- Actualizar desde /parametros-normativos cuando el CACES publique cambios.
-- =============================================================================

DELETE FROM doc_calendario_eventos_normativos WHERE id_sistema = @id_sistema_diitra;

INSERT INTO doc_calendario_eventos_normativos
    (id_sistema, uuid, titulo, descripcion, tipoEvento, fechaInicio, fechaFin, esTodoElDia,
     rolesVisibles, alcance, esPrivado, moduloOrigen, urlAccion, colorHex, alertaDias, activo)
VALUES
(
    @id_sistema_diitra,
    UUID(),
    'Ventana de Autoevaluación Institucional CACES',
    'Período en que los IST completan la autoevaluación interna para el proceso de acreditación CACES 2025-2026. Asegurar que todos los proyectos y evidencias estén actualizados en DIITRA.',
    'Normativo', '2025-09-01', '2025-09-30', 1,
    NULL, 'INSTITUTO', 0, 'SIIES', '/analiticas', '#1E3A8A', 14, 1
),
(
    @id_sistema_diitra,
    UUID(),
    'Plazo límite carga masiva SIIES — Indicadores I+D',
    'Fecha de corte para la subida de evidencias estructuradas (CSV) a la plataforma SIIES del CACES. Exportar reportes desde Analíticas antes de esta fecha.',
    'Normativo', '2025-10-15', NULL, 1,
    'DIITRA_ADMIN', 'INSTITUTO', 0, 'SIIES', '/analiticas', '#DC2626', 30, 1
),
(
    @id_sistema_diitra,
    UUID(),
    'Inicio del Período Académico 2025-2026 II',
    'Apertura del segundo período académico. Los docentes deben registrar su distributivo y horas de investigación asignadas.',
    'Academico', '2025-10-01', NULL, 1,
    NULL, 'INSTITUTO', 0, 'DISTRIBUTIVO', '/investigacion', '#0891B2', 7, 1
),
(
    @id_sistema_diitra,
    UUID(),
    'Cierre de Convocatoria Interna — Proyectos 2025-II',
    'Fecha máxima para la recepción de protocolos de investigación aplicada del segundo semestre 2025.',
    'Institucional', '2025-10-31', NULL, 1,
    NULL, 'INSTITUTO', 0, 'CONVOCATORIAS', '/convocatorias', '#D97706', 7, 1
),
(
    @id_sistema_diitra,
    UUID(),
    'Evaluación Externa CACES — Visita de Pares',
    'Período estimado de la visita de evaluadores externos del CACES. Todas las evidencias deben estar firmadas digitalmente y disponibles en DIITRA.',
    'Normativo', '2026-03-01', '2026-03-15', 1,
    NULL, 'INSTITUTO', 0, 'SIIES', '/analiticas', '#7C3AED', 45, 1
);

-- =================================================================================
-- VISTA DE EVENTOS DE CALENDARIO UNIFICADO
-- =================================================================================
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
-- SEMILLAS: Catálogo de Roles Institucionales (Proyectos y Grupos de Investigación)
-- =============================================================================
INSERT IGNORE INTO inv_cat_roles (uuid, codigo, nombre, ambito, tipo_persona, descripcion, es_director, activo, orden) VALUES
(UUID(), 'DIRECTOR_PROYECTO', 'Director de Proyecto', 'PROYECTO', 'DOCENTE', 'Docente responsable de la dirección científica, técnica y administrativa del proyecto', 1, 1, 1),
(UUID(), 'CO_INVESTIGADOR', 'Co-Investigador', 'PROYECTO', 'DOCENTE', 'Docente con asignación de horas semanales de investigación en el proyecto', 0, 1, 2),
(UUID(), 'SEMILLERISTA_PROYECTO', 'Semillerista', 'PROYECTO', 'ESTUDIANTE', 'Estudiante de pregrado participante en actividades de investigación formativa del proyecto', 0, 1, 3),
(UUID(), 'COORDINADOR_GRUPO', 'Coordinador de Grupo', 'GRUPO', 'DOCENTE', 'Docente titular responsable de coordinar el grupo de investigación formal', 1, 1, 10),
(UUID(), 'MIEMBRO_DOCENTE_GRUPO', 'Miembro Docente', 'GRUPO', 'DOCENTE', 'Docente adscrito como investigador activo del grupo formal', 0, 1, 11),
(UUID(), 'SEMILLERISTA_GRUPO', 'Semillerista de Grupo', 'GRUPO', 'ESTUDIANTE', 'Estudiante vinculado a los semilleros del grupo formal', 0, 1, 12),
(UUID(), 'APOYO_TECNICO_GRUPO', 'Personal de Apoyo Técnico', 'GRUPO', 'ADMINISTRATIVO', 'Personal técnico o administrativo de soporte a las actividades del grupo', 0, 1, 13),
(UUID(), 'INVESTIGADOR_EXTERNO_GRUPO', 'Investigador Externo / Asesor', 'GRUPO', 'EXTERNO', 'Investigador asociado o asesor científico externo a la institución', 0, 1, 14);

-- Nota: Módulo de Soporte e Incidencias (doc_feedback_reportes) gestionado en 01_sistema_base.sql (id_sistema = 10).

-- =============================================================================
-- SECCIÓN: RBAC INSTITUCIONAL DIITRA EN SIGAFI (IDEMPOTENTE)
-- =============================================================================
-- Nota: Esta misma definición idempotente se mantiene de forma independiente en
--       scripts/base_datos/rbac_diitra_sigafi.sql para despliegues en producción.

UPDATE rbac_sistema
SET codigo  = 'diitra',
    detalle = 'Dpto. Investigación e Innovación Traversari'
WHERE LOWER(codigo) = 'diitra';

INSERT INTO rbac_sistema (codigo, detalle, url, icono)
SELECT 'diitra', 'Dpto. Investigación e Innovación Traversari', NULL, NULL
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM rbac_sistema WHERE LOWER(codigo) = 'diitra');

SET @id_sistema_diitra := (SELECT idSistema FROM rbac_sistema WHERE LOWER(codigo) = 'diitra' LIMIT 1);

UPDATE rbac_rol SET codigo_rol = 'diitra_admin',           Nombre = 'Administrador DIITRA',        esActivo = 1 WHERE LOWER(codigo_rol) = 'diitra_admin';
UPDATE rbac_rol SET codigo_rol = 'diitra_docente',         Nombre = 'Docente Investigador DIITRA', esActivo = 1 WHERE LOWER(codigo_rol) = 'diitra_docente';
UPDATE rbac_rol SET codigo_rol = 'diitra_estudiante',      Nombre = 'Estudiante DIITRA',           esActivo = 1 WHERE LOWER(codigo_rol) = 'diitra_estudiante';
UPDATE rbac_rol SET codigo_rol = 'diitra_revisor_externo', Nombre = 'Revisor Externo DIITRA',      esActivo = 1 WHERE LOWER(codigo_rol) = 'diitra_revisor_externo';

INSERT INTO rbac_rol (Nombre, codigo_rol, esActivo)
SELECT 'Administrador DIITRA', 'diitra_admin', 1 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_admin');
INSERT INTO rbac_rol (Nombre, codigo_rol, esActivo)
SELECT 'Docente Investigador DIITRA', 'diitra_docente', 1 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_docente');
INSERT INTO rbac_rol (Nombre, codigo_rol, esActivo)
SELECT 'Estudiante DIITRA', 'diitra_estudiante', 1 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_estudiante');
INSERT INTO rbac_rol (Nombre, codigo_rol, esActivo)
SELECT 'Revisor Externo DIITRA', 'diitra_revisor_externo', 1 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_revisor_externo');

SET @id_rol_admin   := (SELECT idRol FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_admin' LIMIT 1);
SET @id_rol_docente := (SELECT idRol FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_docente' LIMIT 1);
SET @id_rol_est     := (SELECT idRol FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_estudiante' LIMIT 1);
SET @id_rol_revisor := (SELECT idRol FROM rbac_rol WHERE LOWER(codigo_rol) = 'diitra_revisor_externo' LIMIT 1);

UPDATE rbac_modulos
SET Nombre = LOWER(TRIM(Nombre)), esActivo = 1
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

UPDATE rbac_operaciones
SET NombreOperacion = LOWER(TRIM(NombreOperacion))
WHERE LOWER(TRIM(NombreOperacion)) IN ('postular', 'asignar');

INSERT INTO rbac_operaciones (NombreOperacion) SELECT 'ver' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'ver');
INSERT INTO rbac_operaciones (NombreOperacion) SELECT 'editar' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'editar');
INSERT INTO rbac_operaciones (NombreOperacion) SELECT 'crear' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'crear');
INSERT INTO rbac_operaciones (NombreOperacion) SELECT 'aprobar' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'aprobar');
INSERT INTO rbac_operaciones (NombreOperacion) SELECT 'gestionar' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'gestionar');
INSERT INTO rbac_operaciones (NombreOperacion) SELECT 'reportes' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'reportes');
INSERT INTO rbac_operaciones (NombreOperacion) SELECT 'postular' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'postular');
INSERT INTO rbac_operaciones (NombreOperacion) SELECT 'asignar' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'asignar');

SET @op_ver       := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'ver' LIMIT 1);
SET @op_editar    := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'editar' LIMIT 1);
SET @op_crear     := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'crear' LIMIT 1);
SET @op_aprobar   := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'aprobar' LIMIT 1);
SET @op_gestionar := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'gestionar' LIMIT 1);
SET @op_reportes  := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'reportes' LIMIT 1);
SET @op_postular  := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'postular' LIMIT 1);
SET @op_asignar   := (SELECT idOperaciones FROM rbac_operaciones WHERE LOWER(NombreOperacion) = 'asignar' LIMIT 1);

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
    SELECT 1 FROM rbac_modulos_operaciones mo
    WHERE mo.idModulos = pair.idMod AND mo.idOperaciones = pair.idOp
);

INSERT INTO rbac_rol_modulo_operacion (idModulosOperaciones, idRol, fecha_asignacion, esActivo)
SELECT mo.idModulosOperaciones, @id_rol_admin, CURDATE(), 1
FROM rbac_modulos_operaciones mo
JOIN rbac_modulos m ON m.idModulos = mo.idModulos
WHERE m.id_sistema = @id_sistema_diitra AND mo.esActivo = 1
  AND NOT EXISTS (SELECT 1 FROM rbac_rol_modulo_operacion rmo WHERE rmo.idRol = @id_rol_admin AND rmo.idModulosOperaciones = mo.idModulosOperaciones);

INSERT INTO rbac_rol_modulo_operacion (idModulosOperaciones, idRol, fecha_asignacion, esActivo)
SELECT mo.idModulosOperaciones, @id_rol_docente, CURDATE(), 1
FROM rbac_modulos_operaciones mo
JOIN rbac_modulos m ON m.idModulos = mo.idModulos
JOIN rbac_operaciones o ON o.idOperaciones = mo.idOperaciones
WHERE m.id_sistema = @id_sistema_diitra
  AND ((LOWER(m.Nombre) = 'proyectos' AND LOWER(o.NombreOperacion) IN ('ver', 'crear', 'editar', 'postular', 'gestionar', 'reportes'))
       OR (LOWER(m.Nombre) = 'configuracion' AND LOWER(o.NombreOperacion) = 'ver'))
  AND NOT EXISTS (SELECT 1 FROM rbac_rol_modulo_operacion rmo WHERE rmo.idRol = @id_rol_docente AND rmo.idModulosOperaciones = mo.idModulosOperaciones);

INSERT INTO rbac_rol_modulo_operacion (idModulosOperaciones, idRol, fecha_asignacion, esActivo)
SELECT mo.idModulosOperaciones, @id_rol_est, CURDATE(), 1
FROM rbac_modulos_operaciones mo
JOIN rbac_modulos m ON m.idModulos = mo.idModulos
JOIN rbac_operaciones o ON o.idOperaciones = mo.idOperaciones
WHERE m.id_sistema = @id_sistema_diitra
  AND LOWER(m.Nombre) = 'proyectos' AND LOWER(o.NombreOperacion) IN ('ver', 'postular')
  AND NOT EXISTS (SELECT 1 FROM rbac_rol_modulo_operacion rmo WHERE rmo.idRol = @id_rol_est AND rmo.idModulosOperaciones = mo.idModulosOperaciones);

INSERT INTO rbac_rol_modulo_operacion (idModulosOperaciones, idRol, fecha_asignacion, esActivo)
SELECT mo.idModulosOperaciones, @id_rol_revisor, CURDATE(), 1
FROM rbac_modulos_operaciones mo
JOIN rbac_modulos m ON m.idModulos = mo.idModulos
JOIN rbac_operaciones o ON o.idOperaciones = mo.idOperaciones
WHERE m.id_sistema = @id_sistema_diitra
  AND LOWER(m.Nombre) = 'proyectos' AND LOWER(o.NombreOperacion) IN ('ver', 'editar')
  AND NOT EXISTS (SELECT 1 FROM rbac_rol_modulo_operacion rmo WHERE rmo.idRol = @id_rol_revisor AND rmo.idModulosOperaciones = mo.idModulosOperaciones);

-- Reactivación final de integridad referencial y modo seguro
SET SQL_SAFE_UPDATES = 1;
SET FOREIGN_KEY_CHECKS = 1;




