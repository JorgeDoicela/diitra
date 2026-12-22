import React, { useEffect, useState, useCallback, useLayoutEffect, useRef } from 'react';

interface ObservationConnectorsProps {
    containerRef: React.RefObject<HTMLDivElement | null>;
    observations: {
        general?: string;
        carrera?: string;
        titulo?: string;
        descripcion?: string;
        presupuesto?: string;
    };
    hoveredField?: string | null;
}

interface ConnectorLine {
    key: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
}

const areLinesEqual = (a: ConnectorLine[], b: ConnectorLine[]): boolean => {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (
            a[i].key !== b[i].key ||
            Math.abs(a[i].x1 - b[i].x1) > 0.5 ||
            Math.abs(a[i].y1 - b[i].y1) > 0.5 ||
            Math.abs(a[i].x2 - b[i].x2) > 0.5 ||
            Math.abs(a[i].y2 - b[i].y2) > 0.5
        ) {
            return false;
        }
    }
    return true;
};

export const ObservationConnectors: React.FC<ObservationConnectorsProps> = React.memo(({
    containerRef,
    observations,
    hoveredField
}) => {
    const [lines, setLines] = useState<ConnectorLine[]>([]);
    const rafIdRef = useRef<number | null>(null);

    const obsGeneral = observations.general?.trim() || '';
    const obsCarrera = observations.carrera?.trim() || '';
    const obsTitulo = observations.titulo?.trim() || '';
    const obsDescripcion = observations.descripcion?.trim() || '';
    const obsPresupuesto = observations.presupuesto?.trim() || '';

    const updateLines = useCallback(() => {
        const container = containerRef.current;
        if (!container) return;

        // Solo dibujar en pantallas grandes donde las columnas están una al lado de la otra
        if (window.innerWidth < 1024) {
            setLines(prev => (prev.length === 0 ? prev : []));
            return;
        }

        const containerRect = container.getBoundingClientRect();
        const activeEntries: Array<{ key: string; value: string }> = [
            { key: 'general', value: obsGeneral },
            { key: 'carrera', value: obsCarrera },
            { key: 'titulo', value: obsTitulo },
            { key: 'descripcion', value: obsDescripcion },
            { key: 'presupuesto', value: obsPresupuesto },
        ];
        const computedLines: ConnectorLine[] = [];

        for (const { key, value } of activeEntries) {
            if (!value) continue;

            const sourceEl = container.querySelector(`[data-field-anchor="${key}"]`);
            const targetEl = container.querySelector(`[data-comment-anchor="${key}"]`);

            if (sourceEl && targetEl) {
                const sRect = sourceEl.getBoundingClientRect();
                const tRect = targetEl.getBoundingClientRect();

                // Ignorar elementos ocultos (ej. lg:hidden)
                if (sRect.width === 0 && sRect.height === 0) continue;
                if (tRect.width === 0 && tRect.height === 0) continue;

                // Punto de origen: borde derecho del campo observado (alineado al centro del label/insignia)
                const x1 = sRect.right - containerRect.left;
                const y1 = (sRect.top + sRect.height / 2) - containerRect.top;

                // Punto de destino: borde izquierdo del comentario (alineado a la altura del punto de viñeta)
                const x2 = tRect.left - containerRect.left;
                const y2 = (tRect.top + 8) - containerRect.top;

                // Solo trazar si el destino está a la derecha del origen
                if (x2 > x1 + 10) {
                    computedLines.push({ key, x1, y1, x2, y2 });
                }
            }
        }

        setLines(prev => (areLinesEqual(prev, computedLines) ? prev : computedLines));
    }, [containerRef, obsGeneral, obsCarrera, obsTitulo, obsDescripcion, obsPresupuesto]);

    const scheduleUpdate = useCallback(() => {
        if (rafIdRef.current !== null) return;
        rafIdRef.current = window.requestAnimationFrame(() => {
            rafIdRef.current = null;
            updateLines();
        });
    }, [updateLines]);

    useLayoutEffect(() => {
        updateLines();
    }, [updateLines]);

    useEffect(() => {
        window.addEventListener('resize', scheduleUpdate, { passive: true });
        window.addEventListener('scroll', scheduleUpdate, { passive: true });

        // Observador de cambios de tamaño en el contenedor para recalcular ante apertura/cierre de paneles
        let resizeObserver: ResizeObserver | null = null;
        if (containerRef.current && typeof ResizeObserver !== 'undefined') {
            resizeObserver = new ResizeObserver(scheduleUpdate);
            resizeObserver.observe(containerRef.current);
        }

        const timer = setTimeout(updateLines, 100);

        return () => {
            window.removeEventListener('resize', scheduleUpdate);
            window.removeEventListener('scroll', scheduleUpdate);
            if (resizeObserver) resizeObserver.disconnect();
            clearTimeout(timer);
            if (rafIdRef.current !== null) {
                window.cancelAnimationFrame(rafIdRef.current);
                rafIdRef.current = null;
            }
        };
    }, [containerRef, scheduleUpdate, updateLines]);

    if (lines.length === 0) return null;

    return (
        <svg
            className="pointer-events-none absolute inset-0 w-full h-full z-20 hidden lg:block overflow-visible"
            aria-hidden="true"
        >
            {lines.map((line) => {
                const isHovered = hoveredField === line.key;
                const dx = Math.max(25, (line.x2 - line.x1) * 0.45);
                const pathData = `M ${line.x1} ${line.y1} C ${line.x1 + dx} ${line.y1}, ${line.x2 - dx} ${line.y2}, ${line.x2} ${line.y2}`;

                return (
                    <g key={line.key}>
                        {/* Línea conectora bezier */}
                        <path
                            d={pathData}
                            fill="none"
                            stroke={isHovered ? '#ef4444' : 'rgba(239, 68, 68, 0.35)'}
                            strokeWidth={isHovered ? 1.5 : 1}
                            strokeDasharray={isHovered ? 'none' : '4 3'}
                        />

                        {/* Punto de anclaje inicial (en el campo) */}
                        <circle
                            cx={line.x1}
                            cy={line.y1}
                            r={isHovered ? 3 : 2}
                            fill={isHovered ? '#ef4444' : 'rgba(239, 68, 68, 0.5)'}
                        />

                        {/* Punto de anclaje final (en el comentario) */}
                        <circle
                            cx={line.x2}
                            cy={line.y2}
                            r={isHovered ? 3 : 2}
                            fill={isHovered ? '#ef4444' : 'rgba(239, 68, 68, 0.5)'}
                        />
                    </g>
                );
            })}
        </svg>
    );
});

ObservationConnectors.displayName = 'ObservationConnectors';
