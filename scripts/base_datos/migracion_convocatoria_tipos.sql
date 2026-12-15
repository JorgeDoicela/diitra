-- =============================================================================
-- MIGRACIÓN IDEMPOTENTE: Soporte de múltiples tipos por convocatoria (N:M)
-- Base de datos: sigafi_es (Módulo DIITRA)
-- =============================================================================

CREATE TABLE IF NOT EXISTS inv_convocatoria_tipos (
    idConvocatoria     INT NOT NULL,
    idTipoConvocatoria INT NOT NULL,
    PRIMARY KEY (idConvocatoria, idTipoConvocatoria),
    INDEX idx_conv_tipos_tipo (idTipoConvocatoria),
    FOREIGN KEY (idConvocatoria) REFERENCES inv_convocatorias(idConvocatoria) ON DELETE CASCADE,
    FOREIGN KEY (idTipoConvocatoria) REFERENCES inv_tipos_convocatoria(idTipoConvocatoria) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Backfill idempotente desde la columna escalar histórica inv_convocatorias.idTipoConvocatoria
INSERT IGNORE INTO inv_convocatoria_tipos (idConvocatoria, idTipoConvocatoria)
SELECT c.idConvocatoria, c.idTipoConvocatoria
FROM inv_convocatorias c
INNER JOIN inv_tipos_convocatoria t ON t.idTipoConvocatoria = c.idTipoConvocatoria
WHERE c.idTipoConvocatoria IS NOT NULL;
