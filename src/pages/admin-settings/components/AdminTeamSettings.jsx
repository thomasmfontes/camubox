import React, { useState, useMemo } from 'react';
import { Plus, Search, Shield, Trash2, Mail, CheckCircle2, AlertTriangle, X } from 'lucide-react';

export const AdminTeamSettings = ({
    admins,
    isLoading,
    onAddAdmin,
    onRemoveAdmin,
    isSubmitting
}) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
    const [newAdminEmail, setNewAdminEmail] = useState('');

    const filteredAdmins = useMemo(() => {
        return admins.filter(admin => {
            const matchesName = String(admin.name || '').toLowerCase().includes(searchQuery.toLowerCase().trim());
            const matchesEmail = String(admin.email || '').toLowerCase().includes(searchQuery.toLowerCase().trim());
            return matchesName || matchesEmail;
        });
    }, [admins, searchQuery]);

    const handleOpenInviteModal = () => {
        setNewAdminEmail('');
        setIsInviteModalOpen(true);
    };

    const handleCloseInviteModal = () => {
        if (!isSubmitting) {
            setIsInviteModalOpen(false);
        }
    };

    const handleSubmitInvite = async (e) => {
        e.preventDefault();
        const email = newAdminEmail.trim();

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!email || !emailRegex.test(email)) {
            alert('Por favor, informe um endereço de e-mail válido.');
            return;
        }

        const success = await onAddAdmin(email);
        if (success) {
            setIsInviteModalOpen(false);
        }
    };

    return (
        <div className="settings-section-container">
            <div className="section-panel-header">
                <div>
                    <h2 className="section-panel-title">Equipe Administrativa</h2>
                    <p className="section-panel-subtitle">
                        Gerencie os usuários que possuem privilégios de acesso e controle administrativo sobre a CAMUBOX.
                    </p>
                </div>
                <button
                    type="button"
                    className="btn-settings-primary"
                    onClick={handleOpenInviteModal}
                >
                    <Plus size={18} />
                    <span>Convidar Administrador</span>
                </button>
            </div>

            {/* Aviso de Segurança Institucional */}
            <div className="settings-security-notice">
                <Shield size={18} className="notice-icon" aria-hidden="true" />
                <p>
                    <strong>Atenção de Segurança:</strong> Usuários com perfil de Administrador possuem acesso irrestrito ao painel de contratos, armários, vistorias e configurações. Conceda privilégios com cautela.
                </p>
            </div>

            {/* Métricas Rápidas */}
            <div className="metrics-summary-row">
                <div className="metric-pill-card">
                    <span className="metric-pill-label">Total de Administradores</span>
                    <strong className="metric-pill-value">{admins.length}</strong>
                </div>
            </div>

            {/* Barra de Filtros e Busca */}
            <div className="section-toolbar">
                <div className="search-input-wrapper">
                    <Search size={18} className="search-icon" aria-hidden="true" />
                    <input
                        type="text"
                        placeholder="Buscar administrador..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        aria-label="Buscar administradores"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            className="btn-clear-search"
                            onClick={() => setSearchQuery('')}
                            aria-label="Limpar busca"
                        >
                            <X size={16} />
                        </button>
                    )}
                </div>
            </div>

            {/* Lista de Administradores */}
            {isLoading ? (
                <div className="section-loading-state">
                    <div className="spinner-mini-primary" aria-hidden="true" />
                    <span>Carregando administradores...</span>
                </div>
            ) : filteredAdmins.length === 0 ? (
                <div className="section-empty-state">
                    <div className="empty-icon-circle">
                        <Shield size={32} />
                    </div>
                    <h3>Nenhum administrador encontrado</h3>
                    <p>
                        {searchQuery
                            ? `Nenhum resultado encontrado para "${searchQuery}".`
                            : 'Nenhum administrador cadastrado.'}
                    </p>
                </div>
            ) : (
                <div className="team-modern-list">
                    {filteredAdmins.map((admin) => {
                        const initialLetter = String(admin.name || admin.email || 'A').charAt(0).toUpperCase();

                        return (
                            <div key={admin.email} className="team-member-card">
                                <div className="team-card-avatar" aria-hidden="true">
                                    {initialLetter}
                                </div>

                                <div className="team-card-details">
                                    <div className="team-name-row">
                                        <h4 className="team-member-name">{admin.name || 'Administrador'}</h4>
                                        <span className="team-role-badge">
                                            <Shield size={12} aria-hidden="true" />
                                            <span>Administrador</span>
                                        </span>
                                    </div>
                                    <div className="team-card-email">
                                        <Mail size={14} className="email-icon" aria-hidden="true" />
                                        <span>{admin.email}</span>
                                    </div>
                                </div>

                                <div className="team-card-actions">
                                    <button
                                        type="button"
                                        className="btn-action-delete"
                                        onClick={() => onRemoveAdmin(admin.email)}
                                        title="Remover acesso administrativo"
                                        aria-label={`Remover privilégio administrativo de ${admin.email}`}
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Modal de Convidar Administrador */}
            {isInviteModalOpen && (
                <div
                    className="settings-modal-overlay"
                    onClick={handleCloseInviteModal}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="modal-admin-title"
                >
                    <div className="settings-modal-card" onClick={e => e.stopPropagation()}>
                        <header className="settings-modal-header">
                            <div className="modal-title-bundle">
                                <span className="modal-icon-badge slate">
                                    <Shield size={20} />
                                </span>
                                <h3 id="modal-admin-title">Convidar Novo Administrador</h3>
                            </div>
                            <button
                                type="button"
                                className="btn-modal-close"
                                onClick={handleCloseInviteModal}
                                disabled={isSubmitting}
                                aria-label="Fechar modal"
                            >
                                <X size={20} />
                            </button>
                        </header>

                        <form onSubmit={handleSubmitInvite} className="settings-modal-body">
                            <div className="modal-info-box">
                                <AlertTriangle size={18} className="info-box-icon" />
                                <p>
                                    O usuário já deve estar cadastrado na plataforma CAMUBOX com a conta Google/Microsoft informada. Ao confirmar, ele receberá permissões completas de gestão.
                                </p>
                            </div>

                            <div className="form-field-group">
                                <label htmlFor="new_admin_email">E-mail do Administrador *</label>
                                <div className="input-with-icon-box">
                                    <Mail size={18} className="input-leading-icon" aria-hidden="true" />
                                    <input
                                        id="new_admin_email"
                                        type="email"
                                        placeholder="exemplo@faculdade.com"
                                        value={newAdminEmail}
                                        onChange={e => setNewAdminEmail(e.target.value)}
                                        required
                                        autoFocus
                                    />
                                </div>
                                <span className="field-helper-text">
                                    Informe o e-mail institucional ou cadastrado pelo usuário
                                </span>
                            </div>

                            <footer className="settings-modal-footer">
                                <button
                                    type="button"
                                    className="btn-settings-secondary"
                                    onClick={handleCloseInviteModal}
                                    disabled={isSubmitting}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    className="btn-settings-primary"
                                    disabled={isSubmitting || !newAdminEmail.trim()}
                                >
                                    {isSubmitting ? (
                                        <>
                                            <span className="spinner-mini-white" aria-hidden="true" />
                                            <span>Verificando...</span>
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle2 size={18} />
                                            <span>Conceder Acesso</span>
                                        </>
                                    )}
                                </button>
                            </footer>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
