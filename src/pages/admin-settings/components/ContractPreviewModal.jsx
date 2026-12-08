import React, { useEffect } from 'react';
import { FileText, X, Check } from 'lucide-react';

export const ContractPreviewModal = ({ isOpen, onClose, contractText }) => {
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && isOpen) {
                onClose();
            }
        };

        if (isOpen) {
            document.body.style.overflow = 'hidden';
            window.addEventListener('keydown', handleKeyDown);
        } else {
            document.body.style.overflow = '';
        }

        return () => {
            document.body.style.overflow = '';
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    return (
        <div
            className="terms-modal-overlay"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-labelledby="preview-terms-title"
        >
            <div className="terms-modal-card" onClick={e => e.stopPropagation()}>
                <header className="terms-modal-header">
                    <div className="terms-modal-title-wrapper">
                        <FileText size={19} className="modal-title-icon" aria-hidden="true" />
                        <h2 id="preview-terms-title">Pré-visualização: Termos e Condições de Locação</h2>
                    </div>
                    <button
                        type="button"
                        className="terms-modal-close-btn"
                        onClick={onClose}
                        aria-label="Fechar pré-visualização"
                    >
                        <X size={20} />
                    </button>
                </header>

                <div className="terms-modal-body custom-scrollbar">
                    <div className="contract-preview-context-banner">
                        <span className="context-banner-tag">Modo de Pré-visualização</span>
                        <p>Esta é a reprodução exata de como o aluno lê o contrato durante o checkout de locação.</p>
                    </div>

                    {/* Renderização segura: texto puro com pre-wrap, sem injeção de HTML não confiável */}
                    <div className="terms-legal-text" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                        {contractText || 'Nenhum texto de contrato configurado.'}
                    </div>
                </div>

                <footer className="terms-modal-footer">
                    <button
                        type="button"
                        className="btn-modal-dismiss"
                        onClick={onClose}
                    >
                        Concluir Pré-visualização
                    </button>
                </footer>
            </div>
        </div>
    );
};
