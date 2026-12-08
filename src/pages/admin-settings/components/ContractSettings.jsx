import React, { useState, useMemo, useEffect } from 'react';
import { Save, Eye, FileText, Info, RotateCcw, Maximize2, Minimize2, X } from 'lucide-react';
import { ContractPreviewModal } from './ContractPreviewModal';

export const ContractSettings = ({ contractText, onSave, isSaving }) => {
    const [localText, setLocalText] = useState(contractText || '');
    const [prevContractText, setPrevContractText] = useState(contractText);
    const [isPreviewOpen, setIsPreviewOpen] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);

    // Idiomatic React pattern for adjusting state when props change without useEffect
    if (contractText !== prevContractText) {
        setPrevContractText(contractText);
        setLocalText(contractText || '');
    }

    const dirty = localText !== (contractText || '');

    const handleTextChange = (e) => {
        setLocalText(e.target.value);
    };

    const handleReset = () => {
        setLocalText(contractText || '');
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        onSave(localText);
    };

    // Text stats
    const stats = useMemo(() => {
        const text = localText.trim();
        const chars = text.length;
        const words = text ? text.split(/\s+/).length : 0;
        const lines = localText ? localText.split('\n').length : 0;
        return { chars, words, lines };
    }, [localText]);

    // Handle Escape key to exit fullscreen
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && isFullscreen) {
                setIsFullscreen(false);
            }
        };

        if (isFullscreen) {
            document.body.style.overflow = 'hidden';
            window.addEventListener('keydown', handleKeyDown);
        } else {
            document.body.style.overflow = '';
        }

        return () => {
            document.body.style.overflow = '';
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isFullscreen]);

    return (
        <form className="settings-section-form" onSubmit={handleSubmit}>
            <div className="section-panel-header">
                <div>
                    <h2 className="section-panel-title">Termos do Contrato Digital</h2>
                    <p className="section-panel-subtitle">
                        Redija e mantenha atualizado o regulamento contratual aceito no checkout pelos alunos.
                    </p>
                </div>
                <div className="section-header-actions">
                    <button
                        type="button"
                        className="btn-settings-secondary"
                        onClick={() => setIsPreviewOpen(true)}
                    >
                        <Eye size={18} />
                        <span>Pré-visualizar</span>
                    </button>
                </div>
            </div>

            {/* Dica informativa discreta e sutil */}
            <div className="settings-contract-hint" role="note">
                <Info size={15} className="hint-icon" aria-hidden="true" />
                <span>O texto abaixo é apresentado e aceito digitalmente pelos alunos durante o fluxo de checkout.</span>
            </div>

            {/* Editor de Contrato Amplo */}
            <div className="contract-editor-container">
                <div className="contract-editor-toolbar">
                    <div className="toolbar-title-wrap">
                        <FileText size={16} aria-hidden="true" />
                        <span>Regulamento de Locação</span>
                    </div>
                    <div className="toolbar-stats">
                        <span className="stat-item"><strong>{stats.words}</strong> palavras</span>
                        <span className="stat-separator">•</span>
                        <span className="stat-item"><strong>{stats.chars}</strong> caracteres</span>
                        <span className="stat-separator">•</span>
                        <span className="stat-item"><strong>{stats.lines}</strong> linhas</span>
                    </div>
                    <button
                        type="button"
                        className="btn-toggle-fullscreen"
                        onClick={() => setIsFullscreen(true)}
                        title="Expandir em tela cheia para editar com mais conforto"
                        aria-label="Expandir editor em tela cheia"
                    >
                        <Maximize2 size={14} aria-hidden="true" />
                        <span className="btn-fullscreen-label">Tela Cheia</span>
                    </button>
                </div>

                <textarea
                    className="contract-editor-textarea"
                    value={localText}
                    onChange={handleTextChange}
                    placeholder="Digite ou cole aqui os termos e condições do contrato digital..."
                    aria-label="Texto integral do contrato digital"
                    rows={20}
                />
            </div>

            {/* Barra de Ações */}
            <div className="settings-form-actions">
                {dirty && (
                    <button
                        type="button"
                        className="btn-settings-secondary"
                        onClick={handleReset}
                        disabled={isSaving}
                    >
                        <RotateCcw size={16} />
                        <span>Descartar Alterações</span>
                    </button>
                )}
                <button
                    type="submit"
                    className="btn-settings-primary"
                    disabled={isSaving || !dirty}
                >
                    {isSaving ? (
                        <>
                            <span className="spinner-mini-white" aria-hidden="true" />
                            <span>Salvando Contrato...</span>
                        </>
                    ) : (
                        <>
                            <Save size={18} />
                            <span>Salvar Contrato</span>
                        </>
                    )}
                </button>
            </div>

            {/* Modal de Pré-visualização idêntico ao checkout */}
            <ContractPreviewModal
                isOpen={isPreviewOpen}
                onClose={() => setIsPreviewOpen(false)}
                contractText={localText}
            />

            {/* Modo de Edição em Tela Cheia (Especialmente potente no mobile) */}
            {isFullscreen && (
                <div className="contract-fullscreen-overlay" role="dialog" aria-modal="true" aria-label="Editor de contrato em tela cheia">
                    <header className="fullscreen-editor-header">
                        <div className="fullscreen-header-left">
                            <FileText size={18} className="fullscreen-icon" />
                            <div className="fullscreen-header-title">
                                <h3>Editor do Contrato</h3>
                                <div className="fullscreen-live-stats">
                                    <span>{stats.words} palavras</span>
                                    <span>•</span>
                                    <span>{stats.chars} caracteres</span>
                                    {dirty && <span className="fullscreen-dirty-badge">Alterações pendentes</span>}
                                </div>
                            </div>
                        </div>

                        <div className="fullscreen-header-actions">
                            <button
                                type="button"
                                className="btn-fullscreen-preview"
                                onClick={() => setIsPreviewOpen(true)}
                            >
                                <Eye size={16} />
                                <span>Pré-visualizar</span>
                            </button>
                            <button
                                type="button"
                                className="btn-fullscreen-save"
                                onClick={() => onSave(localText)}
                                disabled={isSaving || !dirty}
                            >
                                {isSaving ? <span className="spinner-mini-white" /> : <Save size={16} />}
                                <span>Salvar</span>
                            </button>
                            <button
                                type="button"
                                className="btn-fullscreen-close"
                                onClick={() => setIsFullscreen(false)}
                                aria-label="Sair da tela cheia"
                                title="Sair da tela cheia (Esc)"
                            >
                                <X size={20} />
                            </button>
                        </div>
                    </header>

                    <div className="fullscreen-editor-body">
                        <textarea
                            className="fullscreen-textarea"
                            value={localText}
                            onChange={handleTextChange}
                            placeholder="Digite ou edite o contrato digital..."
                            aria-label="Texto integral do contrato digital em tela cheia"
                            autoFocus
                        />
                    </div>
                </div>
            )}
        </form>
    );
};
