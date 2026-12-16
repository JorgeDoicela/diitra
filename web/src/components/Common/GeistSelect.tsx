import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Search, Lock } from 'lucide-react';

export interface GeistSelectOption<T extends string | number = string | number> {
    value: T;
    label: string;
    disabled?: boolean;
}

export interface GeistSelectProps<T extends string | number = string | number> {
    value?: T;
    /** Habilita selección múltiple (usar junto con values y onChangeValues) */
    multiple?: boolean;
    /** Lista de valores seleccionados cuando multiple={true} */
    values?: T[];
    options?: GeistSelectOption<T>[];
    children?: React.ReactNode;
    placeholder?: string;
    disabled?: boolean;
    readOnly?: boolean;
    className?: string;
    /** Clase Tailwind opcional para ajustar la altura máxima de la lista desplegable */
    menuMaxHeightClass?: string;
    /** Altura máxima CSS del popover flotante (ej. 'min(68vh, 640px)') */
    popoverMaxHeight?: string;
    /** Oculta el contador numérico dentro del botón cuando multiple={true} */
    hideMultipleCount?: boolean;
    onChange?: (val: T) => void;
    /** Callback en modo multiple={true} */
    onChangeValues?: (vals: T[]) => void;
    onFocus?: () => void;
    onBlur?: () => void;
    name?: string;
    required?: boolean;
    validationMessage?: string;
    style?: React.CSSProperties;
}

export const GeistSelect = <T extends string | number = string | number>({
    value,
    multiple = false,
    values,
    options,
    children,
    placeholder = 'Seleccione una opción...',
    disabled = false,
    readOnly = false,
    className = '',
    menuMaxHeightClass = 'max-h-64',
    popoverMaxHeight = '360px',
    hideMultipleCount = false,
    onChange,
    onChangeValues,
    onFocus,
    onBlur,
    name,
    required = false,
    validationMessage,
    style
}: GeistSelectProps<T>) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const containerRef = useRef<HTMLDivElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const proxyInputRef = useRef<HTMLInputElement>(null);

    const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
        top: 0,
        left: 0,
        width: 0
    });

    const [popoverPlacement, setPopoverPlacement] = useState<{ vertical: 'top' | 'bottom' }>({
        vertical: 'bottom'
    });

    // Extraer opciones ya sea por la prop options o dinámicamente de <option> children
    const parsedOptions = useMemo<GeistSelectOption<T>[]>(() => {
        if (options && options.length > 0) return options;
        if (!children) return [];

        const extracted: GeistSelectOption<T>[] = [];

        const extractText = (node: React.ReactNode): string => {
            if (typeof node === 'string') return node;
            if (typeof node === 'number') return String(node);
            if (Array.isArray(node)) return node.map(extractText).join('');
            if (React.isValidElement(node) && (node.props as any)?.children) {
                return extractText((node.props as any).children);
            }
            return '';
        };

        const processChild = (child: React.ReactNode) => {
            if (!React.isValidElement(child)) return;
            if (child.type === 'option') {
                const val = ((child.props as any).value !== undefined ? (child.props as any).value : (child.props as any).children) as T;
                const extractedText = extractText((child.props as any).children);
                const lbl = extractedText.trim() !== '' 
                    ? extractedText 
                    : (val !== undefined && val !== null ? String(val) : '');
                extracted.push({
                    value: val,
                    label: lbl,
                    disabled: Boolean((child.props as any).disabled)
                });
            } else if (child.type === React.Fragment && (child.props as any).children) {
                React.Children.forEach((child.props as any).children, processChild);
            }
        };

        React.Children.forEach(children, processChild);
        return extracted;
    }, [options, children]);

    // Valores seleccionados en modo múltiple
    const normalizedValues = useMemo<T[]>(() => {
        if (!multiple) return [];
        return Array.isArray(values) ? values : [];
    }, [multiple, values]);

    const selectedOptionsList = useMemo(() => {
        if (!multiple) return [];
        return normalizedValues
            .map(v => parsedOptions.find(opt => opt.value === v || String(opt.value) === String(v)))
            .filter((opt): opt is GeistSelectOption<T> => Boolean(opt));
    }, [multiple, normalizedValues, parsedOptions]);

    // Encontrar la opción seleccionada actual (modo simple)
    const selectedOption = useMemo(() => {
        if (multiple || value === undefined || value === null) return null;
        // Coincidencia exacta o conversión a string
        const match = parsedOptions.find(opt => opt.value === value || String(opt.value) === String(value));
        if (match) return match;
        return null;
    }, [multiple, parsedOptions, value]);

    // Texto visible inmediatamente (sin esperar a que termine la petición HTTP del catálogo)
    const displayLabel = useMemo(() => {
        if (multiple) {
            if (selectedOptionsList.length > 0) {
                return selectedOptionsList.map(opt => opt.label).join(', ');
            }
            if (normalizedValues.length > 0) {
                return normalizedValues.map(String).join(', ');
            }
            return placeholder;
        }
        if (selectedOption) return selectedOption.label;
        if (value !== undefined && value !== null && value !== '' && value !== 0 && value !== '0') {
            return String(value);
        }
        return placeholder;
    }, [multiple, selectedOptionsList, normalizedValues, selectedOption, value, placeholder]);

    const isValueSelected = multiple
        ? normalizedValues.length > 0
        : Boolean(selectedOption) || (value !== undefined && value !== null && value !== '' && value !== 0 && value !== '0');

    // Opciones filtradas por término de búsqueda
    const filteredOptions = useMemo(() => {
        if (!searchTerm.trim()) return parsedOptions;
        const q = searchTerm.toLowerCase().trim();
        return parsedOptions.filter(opt => 
            opt.label.toLowerCase().includes(q) || String(opt.value).toLowerCase().includes(q)
        );
    }, [parsedOptions, searchTerm]);

    const isInteractive = !disabled && !readOnly;

    const toggleOpen = () => {
        if (!isInteractive) return;
        if (!isOpen) {
            setIsOpen(true);
            setSearchTerm('');
            onFocus?.();
        } else {
            setIsOpen(false);
            onBlur?.();
        }
    };

    // Calcular posición exacta en viewport con escape de stacking context
    useEffect(() => {
        if (!isOpen) return;

        const updatePosition = () => {
            if (!containerRef.current) return;
            const rect = containerRef.current.getBoundingClientRect();
            const popoverHeight = 340;
            const spaceBelow = window.innerHeight - rect.bottom;
            const spaceAbove = rect.top;

            const isTop = (spaceBelow < popoverHeight && spaceAbove > spaceBelow);

            // Ancho inteligente responsivo
            const viewportWidth = window.innerWidth;
            const minResponsiveWidth = viewportWidth >= 1024 
                ? 620 
                : viewportWidth >= 640 
                ? 480 
                : viewportWidth - 32;

            const targetWidth = Math.min(
                Math.max(rect.width, minResponsiveWidth),
                Math.min(780, viewportWidth - 32)
            );

            let leftPos = rect.left;
            if (viewportWidth < 640) {
                leftPos = 16;
            } else if (leftPos + targetWidth > viewportWidth - 16) {
                leftPos = Math.max(16, rect.right - targetWidth);
            }

            const topPos = isTop ? rect.top - 6 : rect.bottom + 6;

            setCoords({
                top: topPos,
                left: leftPos,
                width: targetWidth
            });

            setPopoverPlacement({ vertical: isTop ? 'top' : 'bottom' });
        };

        updatePosition();
        window.addEventListener('scroll', updatePosition, true);
        window.addEventListener('resize', updatePosition);

        // Autofocus en búsqueda si hay más de 5 opciones
        if (parsedOptions.length > 5) {
            setTimeout(() => {
                searchInputRef.current?.focus();
            }, 50);
        }

        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;
            if (
                containerRef.current && !containerRef.current.contains(target) &&
                popoverRef.current && !popoverRef.current.contains(target)
            ) {
                setIsOpen(false);
                onBlur?.();
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsOpen(false);
                onBlur?.();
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
    }, [isOpen, onBlur, parsedOptions.length]);

    const handleSelect = (val: T) => {
        if (multiple) {
            const exists = normalizedValues.some(v => v === val || String(v) === String(val));
            const nextValues = exists
                ? normalizedValues.filter(v => v !== val && String(v) !== String(val))
                : [...normalizedValues, val];
            onChangeValues?.(nextValues);
            if (proxyInputRef.current) {
                proxyInputRef.current.dispatchEvent(new Event('change', { bubbles: true }));
            }
            return;
        }
        onChange?.(val);
        setIsOpen(false);
        onBlur?.();
        if (proxyInputRef.current) {
            proxyInputRef.current.dispatchEvent(new Event('change', { bubbles: true }));
        }
    };

    const proxyValue = multiple
        ? (normalizedValues.length > 0 ? normalizedValues.map(String).join(',') : '')
        : (isValueSelected ? String(value) : '');

    return (
        <div
            ref={containerRef}
            data-validation-anchor={required ? 'true' : undefined}
            className="relative w-full"
            style={style}
        >
            {required && (
                <input
                    ref={proxyInputRef}
                    type="text"
                    name={name}
                    value={proxyValue}
                    onChange={() => {}}
                    required
                    disabled={disabled || readOnly}
                    tabIndex={-1}
                    aria-hidden="true"
                    data-validation-proxy="true"
                    data-validation-message={
                        validationMessage ||
                        (multiple ? 'Selecciona al menos una opción' : 'Selecciona una opción de la lista')
                    }
                    className="sr-only pointer-events-none"
                />
            )}
            {/* Trigger Button */}
            <button
                type="button"
                onClick={toggleOpen}
                disabled={disabled || readOnly}
                title={displayLabel}
                className={`
                    w-full flex items-center justify-between text-left transition-all duration-200 outline-none
                    bg-bg-deep border border-border-thin rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium
                    ${isInteractive ? 'cursor-pointer hover:border-text-main/50' : 'cursor-not-allowed select-none opacity-80 bg-surface/30'}
                    ${isOpen ? 'border-text-main' : ''}
                    ${className}
                `}
            >
                <span className={`truncate min-w-0 pr-2 text-xs sm:text-sm ${isValueSelected ? 'text-text-main font-semibold' : 'text-text-dim/60 font-normal'}`}>
                    {displayLabel}
                </span>

                <div className="shrink-0 flex items-center gap-1.5 pointer-events-none ml-1.5">
                    {multiple && !hideMultipleCount && normalizedValues.length > 1 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-text-main text-bg-deep text-[10px] font-mono font-bold leading-none">
                            {normalizedValues.length}
                        </span>
                    )}
                    {!isInteractive ? (
                        <Lock className="w-4 h-4 text-text-dim/70" />
                    ) : (
                        <ChevronDown 
                            className={`w-4 h-4 text-text-dim transition-transform duration-200 ${isOpen ? 'rotate-180 text-text-main' : ''}`} 
                        />
                    )}
                </div>
            </button>

            {/* Floating Popover Menu via React Portal (Siempre encima de todo) */}
            {isOpen && isInteractive && typeof document !== 'undefined' && createPortal(
                <div
                    ref={popoverRef}
                    style={{
                        position: 'fixed',
                        top: `${coords.top}px`,
                        left: `${coords.left}px`,
                        width: `${coords.width}px`,
                        maxHeight: popoverMaxHeight,
                        zIndex: 999999,
                        transform: popoverPlacement.vertical === 'top' ? 'translateY(-100%)' : undefined,
                    }}
                    className="bg-bg-deep border border-border-thin rounded-xl shadow-2xl p-2 animate-fade-in flex flex-col"
                >
                    {/* Buscador inteligente si hay más de 5 opciones */}
                    {parsedOptions.length > 5 && (
                        <div className="relative mb-2 pb-2 border-b border-border-thin/50 px-1 pt-0.5 shrink-0">
                            <div className="relative flex items-center">
                                <Search className="w-3.5 h-3.5 text-text-dim absolute left-2.5 pointer-events-none" />
                                <input
                                    ref={searchInputRef}
                                    type="text"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    placeholder="Buscar en la lista..."
                                    className="w-full bg-surface border border-border-thin/60 rounded-lg pl-8 pr-3 py-2 text-xs text-text-main placeholder:text-text-dim/50 outline-none focus:border-text-main transition-colors font-medium"
                                />
                            </div>
                        </div>
                    )}

                    {/* Lista de Opciones */}
                    <div className={`overflow-y-auto ${menuMaxHeightClass} min-h-0 space-y-1 custom-scrollbar pr-1 flex-1`}>
                        {filteredOptions.length === 0 ? (
                            <div className="py-4 px-3 text-center text-xs text-text-dim italic">
                                No se encontraron opciones que coincidan
                            </div>
                        ) : (
                            filteredOptions.map((option, idx) => {
                                const isSelected = multiple
                                    ? normalizedValues.some(v => v === option.value || String(v) === String(option.value))
                                    : String(option.value) === String(value);
                                const isFirstDefault = !multiple && idx === 0 && (option.value === 0 || option.value === '' || String(option.label).startsWith('--') || String(option.label).startsWith('Seleccione'));

                                return (
                                    <button
                                        key={`${option.value}-${idx}`}
                                        type="button"
                                        disabled={option.disabled}
                                        onClick={() => handleSelect(option.value)}
                                        title={option.label}
                                        className={`
                                            w-full flex items-start justify-between px-3.5 py-2.5 rounded-lg text-xs transition-colors text-left gap-3
                                            ${isSelected 
                                                ? 'bg-text-main text-bg-deep font-bold shadow-xs' 
                                                : isFirstDefault 
                                                ? 'text-text-dim/80 hover:bg-surface-hover hover:text-text-main italic font-medium'
                                                : 'text-text-main hover:bg-surface-hover font-semibold'
                                            }
                                            ${option.disabled ? 'opacity-40 cursor-default' : 'cursor-pointer'}
                                        `}
                                    >
                                        <span className="leading-relaxed whitespace-normal break-words flex-1 text-xs">
                                            {option.label}
                                        </span>
                                        {isSelected && (
                                            <Check className="w-4 h-4 shrink-0 text-bg-deep mt-0.5" />
                                        )}
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};
