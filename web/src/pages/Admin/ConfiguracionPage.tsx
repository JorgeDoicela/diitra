import React, { useState } from 'react';
import { 
    Calendar, BookOpen, Plus, Search, Settings2, Tag, Globe, BarChart2
} from 'lucide-react';
import { useConfiguracion } from './Configuracion/useConfiguracion';
import { LineasTab } from './Configuracion/LineasTab';
import { PeriodosTab } from './Configuracion/PeriodosTab';
import { ProductosTab } from './Configuracion/ProductosTab';
import { DominiosTab } from './Configuracion/DominiosTab';
import { IndicadoresTab } from './Configuracion/IndicadoresTab';
import { CalendarioTab } from './Configuracion/CalendarioTab';
import { ConfiguracionDetailDrawer } from './Configuracion/ConfiguracionDetailDrawer';
import { useExternalDraft, DraftBanner, type DraftMeta } from '../../core/drafts';

interface ConfiguracionPageProps {
    embedded?: boolean;
}

const ConfiguracionPage: React.FC<ConfiguracionPageProps> = ({ embedded = false }) => {
    const hook = useConfiguracion();
    const {
        activeTab,
        setActiveTab,
        search,
        setSearch,
        handleOpenLineaModal,
        handleOpenProductoModal,
        handleOpenDominioModal,
        handleOpenIndicadorModal,
        handleOpenCalendarioModal
    } = hook;

    const [detailItem, setDetailItem] = useState<{
        type: 'linea' | 'periodo' | 'producto' | 'dominio' | 'indicador' | 'calendario';
        data: any;
    } | null>(null);

    const {
        drafts: configDrafts,
        discardDraft: discardConfigDraft,
        discardAll: discardAllConfigDrafts,
    } = useExternalDraft('config:');

    const handleRestoreConfigDraft = (draft: DraftMeta) => {
        if (draft.draftId.startsWith('config:linea:')) {
            setActiveTab('lineas');
            const target = draft.actionType === 'edit' && draft.entityId
                ? hook.filteredLineas.find(l => l.uuid === draft.entityId) ?? null
                : null;
            handleOpenLineaModal(target);
        } else if (draft.draftId.startsWith('config:producto:')) {
            setActiveTab('productos');
            const target = draft.actionType === 'edit' && draft.entityId
                ? hook.filteredProductos.find(p => p.uuid === draft.entityId) ?? null
                : null;
            handleOpenProductoModal(target);
        } else if (draft.draftId.startsWith('config:indicador:')) {
            setActiveTab('indicadores');
            const target = draft.actionType === 'edit' && draft.entityId
                ? hook.filteredIndicadores.find(i => String(i.idConfig) === draft.entityId) ?? null
                : null;
            handleOpenIndicadorModal(target);
        } else if (draft.draftId.startsWith('config:calendario:')) {
            setActiveTab('calendario');
            const target = draft.actionType === 'edit' && draft.entityId
                ? hook.filteredCalendario.find(c => c.uuid === draft.entityId) ?? null
                : null;
            handleOpenCalendarioModal(target);
        }
    };

    return (
        <main className={`flex-1 ${embedded ? '' : 'bg-bg-deep p-4 md:p-10 overflow-y-auto'}`}>
            <header className={`flex flex-col lg:flex-row ${embedded ? 'justify-end mb-6' : 'justify-between mb-10 lg:mb-16'} items-start lg:items-end animate-fade-up gap-8 lg:gap-0`}>
                {!embedded && (
                    <div className="space-y-2">
                        <div className="section-label text-text-main">
                            <Settings2 size={10} className="text-text-main animate-spin-slow" />
                            <span>Catálogos Institucionales</span>
                        </div>
                        <h1 className="text-2xl md:text-3xl font-black text-text-main tracking-tight uppercase">
                            Configuración del Sistema
                        </h1>
                        <p className="text-xs text-text-dim max-w-md leading-relaxed">
                            Mantenimiento de parámetros globales, periodos de acreditación, líneas Unesco y calendarios académicos oficiales.
                        </p>
                    </div>
                )}

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
                    <div className="relative flex-1 sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-dim" size={14} />
                        <input 
                            type="text" 
                            placeholder="Buscar parámetro..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="input-vercel !pl-9 w-full"
                        />
                    </div>
                    {activeTab === 'lineas' && (
                        <button 
                            onClick={() => handleOpenLineaModal()}
                            className="btn-vercel-primary"
                        >
                            <Plus size={14} strokeWidth={3} />
                            Nueva Línea
                        </button>
                    )}
                    {activeTab === 'productos' && (
                        <button 
                            onClick={() => handleOpenProductoModal()}
                            className="btn-vercel-primary"
                        >
                            <Plus size={14} strokeWidth={3} />
                            Nuevo Tipo
                        </button>
                    )}
                    {activeTab === 'dominios' && (
                        <button 
                            onClick={() => handleOpenDominioModal()}
                            className="btn-vercel-primary"
                        >
                            <Plus size={14} strokeWidth={3} />
                            Nuevo Dominio
                        </button>
                    )}
                    {activeTab === 'indicadores' && (
                        <button 
                            onClick={() => handleOpenIndicadorModal()}
                            className="btn-vercel-primary"
                        >
                            <Plus size={14} strokeWidth={3} />
                            Nuevo Indicador
                        </button>
                    )}
                    {activeTab === 'calendario' && (
                        <button 
                            onClick={() => handleOpenCalendarioModal()}
                            className="btn-vercel-primary"
                        >
                            <Plus size={14} strokeWidth={3} />
                            Nuevo Hito
                        </button>
                    )}
                </div>
            </header>

            <DraftBanner
                items={configDrafts}
                variant="page"
                contextText="de configuración"
                onRestoreItem={handleRestoreConfigDraft}
                onDiscardItem={discardConfigDraft}
                onDiscardAll={discardAllConfigDrafts}
                className="mb-6"
            />

            <div className="tabs-vercel">
                <button
                    onClick={() => { setActiveTab('lineas'); setSearch(''); }}
                    className={`tab-vercel-item flex items-center gap-2 ${
                        activeTab === 'lineas' ? 'active' : ''
                    }`}
                >
                    <BookOpen size={14} />
                    <span>Líneas de Investigación</span>
                </button>
                <button
                    onClick={() => { setActiveTab('periodos'); setSearch(''); }}
                    className={`tab-vercel-item flex items-center gap-2 ${
                        activeTab === 'periodos' ? 'active' : ''
                    }`}
                >
                    <Calendar size={14} />
                    <span>Períodos Académicos</span>
                </button>
                <button
                    onClick={() => { setActiveTab('productos'); setSearch(''); }}
                    className={`tab-vercel-item flex items-center gap-2 ${
                        activeTab === 'productos' ? 'active' : ''
                    }`}
                >
                    <Tag size={14} />
                    <span>Tipos de Productos</span>
                </button>
                <button
                    onClick={() => { setActiveTab('dominios'); setSearch(''); }}
                    className={`tab-vercel-item flex items-center gap-2 ${
                        activeTab === 'dominios' ? 'active' : ''
                    }`}
                >
                    <Globe size={14} />
                    <span>Dominios Académicos</span>
                </button>
                <button
                    onClick={() => { setActiveTab('indicadores'); setSearch(''); }}
                    className={`tab-vercel-item flex items-center gap-2 ${
                        activeTab === 'indicadores' ? 'active' : ''
                    }`}
                >
                    <BarChart2 size={14} />
                    <span>Indicadores CACES</span>
                </button>
                <button
                    onClick={() => { setActiveTab('calendario'); setSearch(''); }}
                    className={`tab-vercel-item flex items-center gap-2 ${
                        activeTab === 'calendario' ? 'active' : ''
                    }`}
                >
                    <Calendar size={14} />
                    <span>Hitos de Calendario</span>
                </button>
            </div>

            <div className="bento-card table-container overflow-x-auto min-h-[400px]">
                {activeTab === 'lineas' && (
                    <LineasTab hook={hook} setDetailItem={setDetailItem} />
                )}
                {activeTab === 'periodos' && (
                    <PeriodosTab hook={hook} setDetailItem={setDetailItem} />
                )}
                {activeTab === 'productos' && (
                    <ProductosTab hook={hook} setDetailItem={setDetailItem} />
                )}
                {activeTab === 'dominios' && (
                    <DominiosTab hook={hook} setDetailItem={setDetailItem} />
                )}
                {activeTab === 'indicadores' && (
                    <IndicadoresTab hook={hook} setDetailItem={setDetailItem} />
                )}
                {activeTab === 'calendario' && (
                    <CalendarioTab hook={hook} setDetailItem={setDetailItem} />
                )}
            </div>

            {/* Shared Detail Drawer */}
            <ConfiguracionDetailDrawer 
                detailItem={detailItem} 
                setDetailItem={setDetailItem} 
                hook={hook} 
            />
        </main>
    );
};

export default ConfiguracionPage;