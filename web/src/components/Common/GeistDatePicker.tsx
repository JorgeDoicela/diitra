import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Calendar as CalendarIcon, X } from 'lucide-react';
import { GeistCalendar } from './GeistCalendar';
import { toDisplayDate, toISODate } from '../../utils/dateFormat';

export interface GeistDatePickerProps {
    value?: string;
    onChange: (dateStr: string) => void;
    /** Formato de entrada/salida: 'display' (DD/MM/YYYY, por defecto) o 'iso' (YYYY-MM-DD) */
    valueFormat?: 'display' | 'iso';
    /** Tamaño visual del trigger */
    size?: 'sm' | 'md';
    label?: string;
    placeholder?: string;
    error?: string;
    disabled?: boolean;
    readOnly?: boolean;
    minDate?: string;
    maxDate?: string;
    className?: string;
    containerClassName?: string;
    clearable?: boolean;
    required?: boolean;
    validationMessage?: string;
    name?: string;
}

export const GeistDatePicker: React.FC<GeistDatePickerProps> = ({
    value = '',
    onChange,
    valueFormat = 'display',
    size = 'md',
    label,
    placeholder = 'dd/mm/aaaa',
    error,
    disabled = false,
    readOnly = false,
    minDate,
    maxDate,
    className = '',
    containerClassName = '',
    clearable = true,
    required = false,
    validationMessage,
    name
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [popoverStyle, setPopoverStyle] = useState<{ top: number; left: number }>({
        top: 0,
        left: 0,
    });
    const containerRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLDivElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);
    const proxyInputRef = useRef<HTMLInputElement>(null);

    const displayValue = valueFormat === 'iso' ? toDisplayDate(value) : value;

    const emitChange = useCallback(
        (ddmmyyyy: string) => {
            if (!ddmmyyyy) {
                onChange('');
            } else {
                onChange(valueFormat === 'iso' ? toISODate(ddmmyyyy) : ddmmyyyy);
            }
            if (proxyInputRef.current) {
                proxyInputRef.current.dispatchEvent(new Event('change', { bubbles: true }));
            }
        },
        [onChange, valueFormat]
    );

    const updatePosition = useCallback(() => {
        const trigger = triggerRef.current;
        if (!trigger) return;
        const rect = trigger.getBoundingClientRect();
        const calendarHeight = 360;
        const calendarWidth = 310;
        const gap = 8;

        const spaceBelow = window.innerHeight - rect.bottom;
        const spaceAbove = rect.top;
        const openAbove = spaceBelow < calendarHeight && spaceAbove > spaceBelow;

        const top = openAbove
            ? Math.max(8, rect.top - calendarHeight - gap)
            : Math.min(window.innerHeight - calendarHeight - 8, rect.bottom + gap);

        let left = rect.left;
        if (left + calendarWidth > window.innerWidth - 8) {
            left = Math.max(8, rect.right - calendarWidth);
        }

        setPopoverStyle({ top, left });
    }, []);

    // Cerrar al hacer clic afuera y reposicionar en portal ante scroll o resize
    useEffect(() => {
        if (!isOpen) return;

        updatePosition();
        window.addEventListener('scroll', updatePosition, true);
        window.addEventListener('resize', updatePosition);

        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;
            const insideTrigger = containerRef.current?.contains(target);
            const insidePopover = popoverRef.current?.contains(target);
            if (!insideTrigger && !insidePopover) {
                setIsOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            window.removeEventListener('scroll', updatePosition, true);
            window.removeEventListener('resize', updatePosition);
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, updatePosition]);

    const handleClear = (e: React.MouseEvent) => {
        e.stopPropagation();
        emitChange('');
        setIsOpen(false);
    };

    return (
        <div ref={containerRef} className={`relative w-full ${containerClassName}`}>
            {label && (
                <label className="block text-[10px] font-bold text-text-dim uppercase tracking-widest ml-1 mb-1.5 sm:mb-2">
                    {label}
                </label>
            )}

            {/* Selector interactivo de fecha (Trigger completo) */}
            <div
                ref={triggerRef}
                data-validation-anchor={required ? 'true' : undefined}
                role="button"
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                tabIndex={disabled || readOnly ? -1 : 0}
                onClick={() => !disabled && !readOnly && setIsOpen(prev => !prev)}
                onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !disabled && !readOnly) {
                        e.preventDefault();
                        setIsOpen(prev => !prev);
                    }
                }}
                className={`
                    relative w-full flex items-center justify-between text-left transition-all duration-200 outline-none select-none
                    bg-bg-deep border border-border-thin font-medium
                    ${size === 'sm' ? 'rounded-lg px-3 py-2 text-xs' : 'rounded-xl px-3.5 py-2.5 text-xs sm:text-sm'}
                    ${!disabled && !readOnly ? 'cursor-pointer hover:border-text-main/50' : 'cursor-default'}
                    ${isOpen ? 'ring-2 ring-text-main/20 border-text-main shadow-sm' : ''}
                    ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
                    ${readOnly ? 'bg-surface/30 opacity-90' : ''}
                    ${error ? 'border-red-500/60 focus:border-red-500' : ''}
                    ${className}
                `}
            >
                {required && (
                    <input
                        ref={proxyInputRef}
                        type="text"
                        name={name}
                        value={displayValue || ''}
                        onChange={() => {}}
                        required
                        disabled={disabled || readOnly}
                        tabIndex={-1}
                        aria-hidden="true"
                        data-validation-proxy="true"
                        data-validation-message={validationMessage || 'Selecciona una fecha'}
                        className="sr-only pointer-events-none"
                    />
                )}
                <span className={`truncate min-w-0 pr-2 ${displayValue ? 'text-text-main font-semibold' : 'text-text-dim/60 font-normal'}`}>
                    {displayValue || placeholder}
                </span>

                <div className="shrink-0 flex items-center gap-1 ml-1.5 text-text-dim">
                    {clearable && Boolean(displayValue) && !disabled && !readOnly && (
                        <button
                            type="button"
                            onClick={handleClear}
                            aria-label="Borrar fecha"
                            title="Borrar fecha"
                            className="p-1 rounded-md text-text-dim hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                    <div className="pointer-events-none flex items-center">
                        <CalendarIcon className={`w-4 h-4 transition-colors ${isOpen ? 'text-text-main' : 'text-text-dim'}`} />
                    </div>
                </div>
            </div>

            {error && (
                <p className="text-[9px] font-bold text-red-500 uppercase tracking-wider mt-1.5 ml-1 animate-fade-in">
                    {error}
                </p>
            )}

            {/* Popover del Calendario Geist montado en portal para evitar recortes por overflow en modales/drawers */}
            {isOpen && !disabled && !readOnly && createPortal(
                <div
                    ref={popoverRef}
                    role="dialog"
                    aria-label="Selector de fecha"
                    style={{
                        position: 'fixed',
                        top: popoverStyle.top,
                        left: popoverStyle.left,
                        zIndex: 10050,
                    }}
                    className="animate-fade-in"
                >
                    <GeistCalendar
                        value={displayValue}
                        onChange={(newVal) => {
                            emitChange(newVal);
                            setIsOpen(false);
                        }}
                        onClose={() => setIsOpen(false)}
                        minDate={minDate}
                        maxDate={maxDate}
                        clearable={clearable}
                    />
                </div>,
                document.body
            )}
        </div>
    );
};
