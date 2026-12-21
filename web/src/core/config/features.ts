/**
 * Banderas de funcionalidad (Feature Flags) del cliente DIITRA.
 *
 * Permiten controlar la visibilidad de módulos y campos en la interfaz de usuario
 * conservando intactas las entidades, endpoints, servicios y componentes subyacentes.
 */
export const FEATURES = {
    /**
     * Controla la visibilidad de los Dominios Académicos / Institucionales en toda la UI
     * (navegación, parámetros normativos, grupos, proyectos, revisión técnica y plantillas).
     * Cambiar a `true` para volver a mostrar el módulo y sus campos en el sistema.
     */
    SHOW_ACADEMIC_DOMAINS: false,
} as const;
