import React, { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, XCircle, X } from 'lucide-react';

export const ActionConfirmModal = ({
    isOpen,
    title,
    message,
    type = 'confirm', // 'confirm' | 'success' | 'error'
    confirmText = 'Confirmar',
    cancelText = 'Cancelar',
    onConfirm,
    onClose,
    isProcessing = false
}) => {
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && isOpen && !isProcessing) {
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
    }, [isOpen, onClose, isProcessing]);

    if (!isOpen) return null;

    return (
        <div
            className="action-modal-overlay"
            onClick={!isProcessing ? onClose : undefined}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-modal-title"
        >
            <div className="action-modal-card" onClick={e => e.stopPropagation()}>
                <div className={`modal-icon-container ${type}`}>
                    {type === 'confirm' && <AlertTriangle size={32} />}
                    {type === 'success' && <CheckCircle2 size={32} />}
                    {type === 'error' && <XCircle size={32} />}
                </div>

                <h3 id="confirm-modal-title">{title}</h3>
                <p>{message}</p>

                <div className="modal-footer-actions">
                    {type === 'confirm' ? (
                        <>
                            <button
                                type="button"
                                className="modal-btn-cancel"
                                onClick={onClose}
                                disabled={isProcessing}
                            >
                                {cancelText}
                            </button>
                            <button
                                type="button"
                                className="modal-btn-confirm"
                                onClick={onConfirm}
                                disabled={isProcessing}
                            >
                                {isProcessing ? (
                                    <span className="spinner-mini-white" aria-hidden="true" />
                                ) : (
                                    confirmText
                                )}
                            </button>
                        </>
                    ) : (
                        <button
                            type="button"
                            className="modal-btn-primary"
                            onClick={onClose}
                        >
                            Entendido
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};
