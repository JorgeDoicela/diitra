import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Lock, Unlock, Shield, Award, Loader2, RefreshCw, X } from 'lucide-react';
import type { CoWorkHandle } from '../../core/cowork/types';
import CollaborationSidebar from './CollaborationSidebar';
import { DocumentDataContext, DocumentMetadataContext, SectionLockContext } from '../../core/documents/context/DocumentDataContext';
import { useDIITRABuilderShell } from './shell/hooks/useDIITRABuilderShell';
import { BuilderHeader } from './shell/components/BuilderHeader';
import { BuilderNavigationSidebar } from './shell/components/BuilderNavigationSidebar';
import { BuilderFloatingTab } from './shell/components/BuilderFloatingTab';
import { OutputSection } from './shell/components/OutputSection';
import { useAuth } from '../../api/AuthContext';
import { BlockClipboardWrapper, getSectionClipboardMeta } from '../../core/clipboard';
import { isSectionTemplateLocked, getSectionTemplateLockReason } from '../../core/documents/templateLockPolicy';
import { resolveCollaborationChatVisibility } from '../../core/cowork';

export type { BuilderSection };

export interface DIITRABuilderShellProps {
    title: string;
    subtitle: string;
    templateCode: string;
    sections: BuilderSection[];
    formData: any;
    setFormData: React.Dispatch<React.SetStateAction<any>>;
    localChangeCount?: number;
    remoteChangeCount?: number;
    cowork: CoWorkHandle;
    onSave?: (data: any) => Promise<void>;
    onClose: () => void;
    readOnly?: boolean;
    readOnlyReason?: string;
    projectStatus?: string;
    entityUuid?: string;
    children: (activeTab: string, cowork: CoWorkHandle) => React.ReactNode;
    canSign?: boolean;
    onUpdateField?: (name: string, value: any) => void;
    signatureType?: string;
    documentUuid?: string;
    hasTemplateUpdate?: boolean;
    instanceVersion?: number;
    templateVersion?: number;
    onUpgradeTemplate?: () => Promise<void>;
    isUpgrading?: boolean;
}

const DIITRABuilderShell: React.FC<DIITRABuilderShellProps> = (props) => {
    const {
        title,
        subtitle,
        templateCode,
        sections,
        formData,
        cowork,
        readOnly = false,
        readOnlyReason,
        projectStatus,
        entityUuid,
        children,
        canSign = true,
        onUpdateField,
        signatureType = 'DIITRA',
        documentUuid,
        hasTemplateUpdate = false,
        instanceVersion,
        templateVersion,
        onUpgradeTemplate,
        isUpgrading = false
    } = props;

    const { isAdminView } = useAuth();
    const isAdmin = isAdminView;
    const { layout, autoSave, pdfAndSign, network } = useDIITRABuilderShell(props);
    const [showUpdateModal, setShowUpdateModal] = useState<boolean>(hasTemplateUpdate);

    const showRightSidebar = useMemo(() => {
        return templateCode !== 'OFICIO_APROBACION';
    }, [templateCode]);

    const chatVisibility = useMemo(
        () =>
            resolveCollaborationChatVisibility({
                isAdmin,
                formData,
                hasExistingChatMessages: layout.hasCollaborationComments,
            }),
        [isAdmin, formData, layout.hasCollaborationComments]
    );

    const isDirectAdminChannel = isAdmin && !chatVisibility.isCollaborative;

    const activeSectionObj = useMemo(() => sections.find(s => s.id === layout.activeTab), [sections, layout.activeTab]);
    const isActiveSectionTemplateLocked = useMemo(
        () => isSectionTemplateLocked(activeSectionObj?.config, isAdmin),
        [activeSectionObj?.config, isAdmin]
    );
    const activeSectionTemplateLockReason = useMemo(
        () => getSectionTemplateLockReason(activeSectionObj?.config),
        [activeSectionObj?.config]
    );

    const shouldShowLockControl = useMemo(() => {
        if (isActiveSectionTemplateLocked) return false;
        // 1. Si la sección está bloqueada, siempre se muestra para informar su estado a cualquier usuario
        if (layout.isSectionBlocked) return true;
        // 2. El Administrador siempre tiene disponible el control institucional de bloqueo en cualquier documento
        if (isAdmin) return true;
        // 3. El Director del Proyecto tiene control si el proyecto cuenta con equipo o es grupal
        if (layout.isDirectorOrAdmin) {
            return chatVisibility.isCollaborative;
        }
        // 4. Miembros regulares no ven el control si la sección está abierta
        return false;
    }, [isActiveSectionTemplateLocked, isAdmin, layout.isDirectorOrAdmin, layout.isSectionBlocked, chatVisibility.isCollaborative]);

    useEffect(() => {
        if (hasTemplateUpdate) {
            setShowUpdateModal(true);
        }
    }, [hasTemplateUpdate]);

    const activeSectionClipboardMeta = useMemo(() => {
        const sec = sections.find(s => s.id === layout.activeTab);
        return getSectionClipboardMeta(layout.activeTab, layout.activeSectionLabel, formData, (sec as any)?.config);
    }, [sections, layout.activeTab, layout.activeSectionLabel, formData]);

    const allSectionIds = useMemo(() => sections.map(s => s.id), [sections]);
    const sectionItemPairs = useMemo(() => sections.map(s => ({ id: s.id, label: s.label })), [sections]);
    const handleCloseSidebar = useCallback(() => layout.setIsSidebarOpen(false), [layout.setIsSidebarOpen]);
    const handleOpenSidebar = useCallback(() => layout.setIsSidebarOpen(true), [layout.setIsSidebarOpen]);

    const metadataContextValue = useMemo(() => ({ readOnlyReason }), [readOnlyReason]);
    const sectionLockContextValue = useMemo(() => ({
        formData,
        readOnly,
        isDirectorOrAdmin: layout.isDirectorOrAdmin,
        onUpdateField
    }), [formData, readOnly, layout.isDirectorOrAdmin, onUpdateField]);

    return (
        <DocumentDataContext.Provider value={formData}>
            <DocumentMetadataContext.Provider value={metadataContextValue}>
                <SectionLockContext.Provider value={sectionLockContextValue}>
                    <div className="fixed inset-0 z-[100] bg-bg-deep flex justify-center items-center p-0 md:p-0 backdrop-blur-sm">
                        <div className="bg-surface w-full h-full flex flex-col shadow-2xl overflow-hidden animate-fade-in">
                            {/* ── Header Universal ── */}
                            <BuilderHeader
                                title={title}
                                subtitle={subtitle}
                                readOnly={readOnly}
                                isSyncing={network.isSyncing}
                                isDirty={autoSave.isDirty}
                                lastSaved={autoSave.lastSaved}
                                isOnline={network.isOnline}
                                isSlowConnection={network.isSlowConnection}
                                users={network.users}
                                isDarkMode={layout.isDarkMode}
                                onClose={autoSave.handleClose}
                                onSave={autoSave.handleSave}
                                toggleTheme={layout.toggleTheme}
                            />

                            <div className="flex flex-1 overflow-hidden relative" ref={layout.bodyContainerRef}>
                                {/* Pestaña de reabrir Navegación (Izquierda) */}
                                {(!layout.isLeftSidebarOpen || (typeof window !== 'undefined' && window.innerWidth < 1024 && !layout.showMobileSections)) && (
                                    <BuilderFloatingTab
                                        position="left"
                                        topPercent={layout.navTopPercent}
                                        xOffset={layout.navXOffset}
                                        isDragging={layout.isDraggingNav}
                                        onMouseDown={layout.startDraggingNav}
                                        onTouchStart={layout.startDraggingNav}
                                        onClick={() => layout.setIsLeftSidebarOpen(true)}
                                    />
                                )}

                                {/* Pestaña de reabrir Actividad (Derecha) */}
                                {!layout.isSidebarOpen && showRightSidebar && (
                                    <BuilderFloatingTab
                                        position="right"
                                        topPercent={layout.chatTopPercent}
                                        xOffset={layout.chatXOffset}
                                        isDragging={layout.isDraggingChat}
                                        isOnline={network.isOnline}
                                        onMouseDown={layout.startDraggingChat}
                                        onTouchStart={layout.startDraggingChat}
                                        onClick={handleOpenSidebar}
                                    />
                                )}

                                {/* ── Sidebar de Navegación (Izquierda) ── */}
                                <BuilderNavigationSidebar
                                    sections={sections}
                                    activeTab={layout.activeTab}
                                    formData={formData}
                                    sectionStatuses={layout.sectionStatuses}
                                    isLeftSidebarOpen={layout.isLeftSidebarOpen}
                                    leftSidebarWidth={layout.leftSidebarWidth}
                                    showMobileSections={layout.showMobileSections}
                                    leftSidebarRef={layout.leftSidebarRef}
                                    setActiveTab={layout.setActiveTab}
                                    setIsLeftSidebarOpen={layout.setIsLeftSidebarOpen}
                                    setShowMobileSections={layout.setShowMobileSections}
                                />

                                {/* Drag Handle Left */}
                                {layout.isLeftSidebarOpen && !layout.showMobileSections && (
                                    <div
                                        onMouseDown={layout.startDraggingLeft}
                                        className="hidden lg:block w-[6px] -mx-[3px] bg-transparent hover:bg-border-hover/50 active:bg-text-dim cursor-col-resize select-none shrink-0 transition-colors duration-150 z-50 h-full relative"
                                    />
                                )}

                                {/* ── Área Principal: Editor & Visor PDF ── */}
                                <div className="flex-1 bg-bg-deep overflow-hidden flex">
                                    {layout.activeTab !== 'output' ? (
                                        <BlockClipboardWrapper
                                            title={activeSectionClipboardMeta.title}
                                            fieldKey={activeSectionClipboardMeta.fieldKey}
                                            instructions={activeSectionClipboardMeta.instructions}
                                            requirementText={activeSectionClipboardMeta.requirementText}
                                            currentContent={activeSectionClipboardMeta.currentContent}
                                            contentSerializer={activeSectionClipboardMeta.contentSerializer}
                                            role={readOnly ? 'reviewer' : 'author'}
                                            className="flex-1 overflow-y-auto custom-scrollbar flex flex-col min-h-0"
                                        >
                                            <div className="flex-1 pt-4 pb-8 px-3 sm:pt-6 sm:pb-12 sm:px-6 md:pt-8 md:pb-16 md:px-12">
                                                <div className="w-full mx-auto max-w-[98%] sm:max-w-[94%]">
                                                    <div className="mb-4 md:mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                                        <div>
                                                            <h3 className="text-lg sm:text-2xl font-black text-text-main tracking-tighter uppercase">{layout.activeSectionLabel}</h3>
                                                            <div className="w-12 sm:w-20 h-1 md:h-1.5 bg-text-main mt-2 md:mt-3 rounded-full" />
                                                        </div>

                                                        {/* Compact Section Lock Control — Gobernanza institucional y de equipo */}
                                                        {!readOnly && layout.activeTab !== 'output' && shouldShowLockControl && (
                                                            <div className="flex items-center gap-2 bg-surface border border-border-thin px-3 py-1.5 rounded-full animate-fade-in text-[9px] font-bold uppercase tracking-wider self-start sm:self-center select-none">
                                                                {layout.isSectionBlocked ? (
                                                                    <>
                                                                        <div className="flex items-center gap-1.5">
                                                                            <Lock size={12} className="text-amber-500 animate-pulse" />
                                                                            <span className="text-amber-500">Sección Bloqueada</span>
                                                                        </div>
                                                                        {layout.isDirectorOrAdmin && (
                                                                            <button
                                                                                onClick={() => autoSave.handleToggleSectionLock(layout.activeTab)}
                                                                                className="ml-1 px-2.5 py-0.5 bg-text-main hover:opacity-90 text-bg-deep transition-all rounded-full font-black text-[8px]"
                                                                            >
                                                                                Desbloquear
                                                                            </button>
                                                                        )}
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <div className="flex items-center gap-1.5">
                                                                            <Unlock size={12} className="text-text-dim" />
                                                                            <span className="text-text-dim">Edición Abierta</span>
                                                                        </div>
                                                                        {layout.isDirectorOrAdmin && (
                                                                            <button
                                                                                onClick={() => autoSave.handleToggleSectionLock(layout.activeTab)}
                                                                                className="ml-1 px-2.5 py-0.5 border border-border-thin hover:border-text-main hover:text-text-main text-text-dim transition-all rounded-full font-black text-[8px]"
                                                                            >
                                                                                Bloquear
                                                                            </button>
                                                                        )}
                                                                    </>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>

                                                    {hasTemplateUpdate && !readOnly && onUpgradeTemplate && !showUpdateModal && (
                                                        <div className="callout-vercel callout-vercel-info mb-8 animate-fade-in flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                                            <div className="flex gap-3">
                                                                <Award size={16} className="text-info mt-0.5 shrink-0" />
                                                                <div>
                                                                    <p className="callout-vercel-title">Nueva versión de plantilla disponible</p>
                                                                    <p className="callout-vercel-body">
                                                                        El administrador ha actualizado el formato oficial de esta plantilla a la versión {templateVersion}. Tu borrador actual utiliza la versión {instanceVersion}. Puedes actualizar para aplicar las últimas secciones y formatos. Tus datos actuales se conservarán.
                                                                    </p>
                                                                </div>
                                                            </div>
                                                            <button
                                                                onClick={onUpgradeTemplate}
                                                                disabled={isUpgrading}
                                                                className="px-4 py-2 bg-info hover:bg-info/90 text-white rounded-xl font-bold text-xs uppercase tracking-wider shrink-0 disabled:opacity-50 transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                                                            >
                                                                {isUpgrading ? (
                                                                    <>
                                                                        <Loader2 size={14} className="animate-spin shrink-0" />
                                                                        <span>Actualizando...</span>
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <RefreshCw size={14} className="shrink-0" />
                                                                        <span>Actualizar Formato</span>
                                                                    </>
                                                                )}
                                                            </button>
                                                        </div>
                                                    )}

                                                    {!readOnly && isActiveSectionTemplateLocked && (
                                                        <div className="callout-vercel callout-vercel-warning mb-8 animate-fade-in">
                                                            <Lock size={16} className="text-warning mt-0.5 shrink-0" />
                                                            <div>
                                                                <p className="callout-vercel-title">Sección protegida por plantilla institucional</p>
                                                                <p className="callout-vercel-body">
                                                                    {activeSectionTemplateLockReason || 'Los campos de esta sección han sido bloqueados desde la configuración de la plantilla y no admiten modificaciones.'}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    )}

                                                    {readOnly && (
                                                        <div className="callout-vercel callout-vercel-warning mb-8 animate-fade-in">
                                                            <Shield size={16} className="text-warning mt-0.5 shrink-0" />
                                                            <div>
                                                                <p className="callout-vercel-title">Vista de solo lectura activa</p>
                                                                <p className="callout-vercel-body">
                                                                    {readOnlyReason === 'state' ? (
                                                                        `Este documento ha sido emitido y firmado formalmente (se encuentra en estado "${projectStatus || 'Oficial'}"), por lo que su contenido ha sido sellado para garantizar la integridad institucional. No se admiten modificaciones.`
                                                                    ) : readOnlyReason === 'review' ? (
                                                                        "Estás visualizando este documento en modo de solo lectura para fines de revisión y auditoría académica."
                                                                    ) : (
                                                                        "Has accedido a este documento en modalidad de solo lectura debido a que no figuras como un miembro activo con permisos de escritura en este proyecto. No podrás realizar modificaciones."
                                                                    )}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* Render de los componentes hijos del documento con el cowork handle */}
                                                    {children(layout.activeTab, cowork)}
                                                </div>
                                            </div>
                                        </BlockClipboardWrapper>
                                    ) : (
                                        /* ── Panel de Finalización y Firma ── */
                                        <OutputSection
                                            title={title}
                                            templateCode={templateCode}
                                            projectStatus={projectStatus}
                                            canSign={canSign}
                                            signatureType={signatureType}
                                            documentUuid={documentUuid}
                                            formData={formData}
                                            pdfUrl={pdfAndSign.pdfUrl}
                                            isGenerating={pdfAndSign.isGenerating}
                                            isDraftMode={pdfAndSign.isDraftMode}
                                            setIsDraftMode={pdfAndSign.setIsDraftMode}
                                            handleGeneratePdf={pdfAndSign.handleGeneratePdf}
                                            isSigning={pdfAndSign.isSigning}
                                            institutionalPassword={pdfAndSign.institutionalPassword}
                                            setInstitutionalPassword={pdfAndSign.setInstitutionalPassword}
                                            handleSignDiitra={pdfAndSign.handleSignDiitra}
                                            signatureCertFile={pdfAndSign.signatureCertFile}
                                            setSignatureCertFile={pdfAndSign.setSignatureCertFile}
                                            signaturePassword={pdfAndSign.signaturePassword}
                                            setSignaturePassword={pdfAndSign.setSignaturePassword}
                                            handleSign={pdfAndSign.handleSign}
                                            signatureRefreshTrigger={pdfAndSign.signatureRefreshTrigger}
                                            isSignedModalOpen={pdfAndSign.isSignedModalOpen}
                                            setIsSignedModalOpen={pdfAndSign.setIsSignedModalOpen}
                                            signedModalData={pdfAndSign.signedModalData}
                                        />
                                    )}
                                </div>

                                {/* Drag Handle Right */}
                                {layout.isSidebarOpen && showRightSidebar && (
                                    <div
                                        onMouseDown={layout.startDraggingRight}
                                        className="hidden lg:block w-[6px] -mx-[3px] bg-transparent hover:bg-border-hover/50 active:bg-text-dim cursor-col-resize select-none shrink-0 transition-colors duration-150 z-50 h-full relative"
                                    />
                                )}

                                {/* ── Collaboration Sidebar (Derecha) ── */}
                                {showRightSidebar && (
                                    <div
                                        ref={layout.rightSidebarRef}
                                        style={{
                                            '--right-sidebar-width': `${layout.rightSidebarWidth}px`,
                                            width: layout.isSidebarOpen ? `${layout.rightSidebarWidth}px` : '0px',
                                            transition: 'width 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                                            willChange: 'width'
                                        } as React.CSSProperties}
                                        className={`
                                            overflow-hidden shrink-0 bg-bg-deep shadow-2xl lg:shadow-none z-40
                                            ${layout.isSidebarOpen ? 'flex border-l border-border-thin' : 'hidden lg:flex border-l-0 invisible pointer-events-none'}
                                        `}
                                    >
                                        <div className="h-full w-full lg:w-[var(--right-sidebar-width)] flex flex-col shrink-0">
                                            <CollaborationSidebar
                                                instanceUuid={cowork.session.documentId}
                                                sectionName={layout.activeTab}
                                                cowork={cowork}
                                                allSections={allSectionIds}
                                                sectionItems={sectionItemPairs}
                                                entityUuid={entityUuid}
                                                projectStatus={projectStatus}
                                                templateCode={templateCode}
                                                onClose={handleCloseSidebar}
                                                sectionStatuses={layout.sectionStatuses}
                                                onSectionStatusChange={layout.setSectionStatus}
                                                onSelectSection={layout.setActiveTab}
                                                showChatTab={chatVisibility.visible}
                                                isDirectAdminChannel={isDirectAdminChannel}
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* ── Modal de Alerta Centrado: Nueva Versión de Plantilla ── */}
                    {hasTemplateUpdate && !readOnly && onUpgradeTemplate && showUpdateModal && (
                        <div className="fixed inset-0 z-[300] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
                            <div className="bg-surface border border-border-thin rounded-2xl p-6 sm:p-8 max-w-lg w-full shadow-2xl relative flex flex-col gap-6 animate-scale-in">
                                {/* Botón cerrar X */}
                                <button
                                    type="button"
                                    onClick={() => setShowUpdateModal(false)}
                                    className="absolute top-4 right-4 text-text-dim hover:text-text-main p-1.5 rounded-full hover:bg-border-thin/30 transition-all cursor-pointer"
                                    title="Cerrar (Mantener versión actual arriba)"
                                >
                                    <X size={18} />
                                </button>

                                {/* Encabezado */}
                                <div className="flex items-start gap-4">
                                    <div className="p-3 bg-info/10 text-info rounded-xl shrink-0">
                                        <Award size={28} />
                                    </div>
                                    <div className="space-y-1 pr-6">
                                        <span className="text-[10px] font-black uppercase tracking-widest text-info bg-info/10 px-2.5 py-0.5 rounded-full">
                                            Actualización disponible
                                        </span>
                                        <h3 className="text-xl sm:text-2xl font-black text-text-main tracking-tight mt-1">
                                            Nueva versión de plantilla disponible
                                        </h3>
                                    </div>
                                </div>

                                {/* Descripción */}
                                <div className="text-sm text-text-dim leading-relaxed bg-bg-deep/50 p-4 rounded-xl border border-border-thin/50">
                                    El administrador ha actualizado el formato oficial de esta plantilla a la versión <strong className="text-text-main font-bold">{templateVersion}</strong>. Tu borrador actual utiliza la versión <strong className="text-text-main font-bold">{instanceVersion}</strong>. Puedes actualizar para aplicar las últimas secciones y formatos. Tus datos actuales se conservarán.
                                </div>

                                {/* Acciones */}
                                <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 pt-2">
                                    <button
                                        type="button"
                                        onClick={() => setShowUpdateModal(false)}
                                        className="w-full sm:w-auto px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-text-dim hover:text-text-main hover:bg-border-thin/20 rounded-xl transition-all cursor-pointer"
                                    >
                                        Continuar con versión {instanceVersion}
                                    </button>

                                    <button
                                        type="button"
                                        onClick={async () => {
                                            await onUpgradeTemplate();
                                            setShowUpdateModal(false);
                                        }}
                                        disabled={isUpgrading}
                                        className="w-full sm:w-auto px-5 py-2.5 bg-info hover:bg-info/90 text-white rounded-xl font-bold text-xs uppercase tracking-wider disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md"
                                    >
                                        {isUpgrading ? (
                                            <>
                                                <Loader2 size={16} className="animate-spin shrink-0" />
                                                <span>Actualizando...</span>
                                            </>
                                        ) : (
                                            <>
                                                <RefreshCw size={16} className="shrink-0" />
                                                <span>Actualizar Formato</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </SectionLockContext.Provider>
            </DocumentMetadataContext.Provider>
        </DocumentDataContext.Provider>
    );
};

export default React.memo(DIITRABuilderShell);
