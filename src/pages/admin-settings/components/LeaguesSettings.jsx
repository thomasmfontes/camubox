import React, { useState, useMemo } from 'react';
import { Plus, Search, Users, Trash2, MessageCircle, X, ChevronLeft, ChevronRight } from 'lucide-react';

export const LeaguesSettings = ({
    leagues,
    isLoading,
    onCreateLeague,
    onDeleteLeague,
    isCreating
}) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [newLeagueName, setNewLeagueName] = useState('');
    const [newLeaguePhone, setNewLeaguePhone] = useState('');

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 12; // 12 ligas por página (grade equilibrada de 1, 2 ou 3 colunas)

    const filteredLeagues = useMemo(() => {
        return leagues.filter(l => {
            const matchesName = String(l.name || '').toLowerCase().includes(searchQuery.toLowerCase().trim());
            const matchesPhone = String(l.phone || '').includes(searchQuery.trim());
            return matchesName || matchesPhone;
        });
    }, [leagues, searchQuery]);

    // Total de páginas sobre todo o conjunto filtrado
    const totalPages = Math.max(1, Math.ceil(filteredLeagues.length / pageSize));
    const safeCurrentPage = Math.min(currentPage, totalPages);

    const paginatedLeagues = useMemo(() => {
        const start = (safeCurrentPage - 1) * pageSize;
        return filteredLeagues.slice(start, start + pageSize);
    }, [filteredLeagues, safeCurrentPage, pageSize]);

    const formatWhatsAppLink = (phoneStr) => {
        if (!phoneStr) return null;
        const clean = String(phoneStr).replace(/\D/g, '');
        if (clean.length < 10) return null;
        const fullNumber = clean.startsWith('55') ? clean : `55${clean}`;
        return `https://wa.me/${fullNumber}`;
    };

    const stats = useMemo(() => {
        const total = leagues.length;
        const withWhatsApp = leagues.filter(l => Boolean(formatWhatsAppLink(l.phone))).length;
        const withoutContact = total - withWhatsApp;
        return { total, withWhatsApp, withoutContact };
    }, [leagues]);

    const handleSearchChange = (val) => {
        setSearchQuery(val);
        setCurrentPage(1); // Reseta para primeira página ao pesquisar
    };

    const handleOpenCreateModal = () => {
        setNewLeagueName('');
        setNewLeaguePhone('');
        setIsCreateModalOpen(true);
    };

    const handleCloseCreateModal = () => {
        if (!isCreating) {
            setIsCreateModalOpen(false);
        }
    };

    const handleSubmitCreate = async (e) => {
        e.preventDefault();
        const name = newLeagueName.trim();
        const phone = newLeaguePhone.trim();

        if (!name) {
            alert('Por favor, informe o nome da liga acadêmica.');
            return;
        }

        const success = await onCreateLeague(name, phone);
        if (success) {
            setIsCreateModalOpen(false);
        }
    };

    return (
        <div className="settings-section-container">
            <div className="section-panel-header">
                <div>
                    <h2 className="section-panel-title">Ligas Acadêmicas</h2>
                    <p className="section-panel-subtitle">
                        Cadastre e gerencie as ligas parceiras e contatos de representação estudantil.
                    </p>
                </div>
                <button
                    type="button"
                    className="btn-settings-primary"
                    onClick={handleOpenCreateModal}
                >
                    <Plus size={18} />
                    <span>Nova Liga</span>
                </button>
            </div>

            {/* Métricas Rápidas */}
            <div className="metrics-summary-row leagues-metrics-row">
                <div className="metric-pill-card">
                    <span className="metric-pill-label">Total Cadastrado</span>
                    <strong className="metric-pill-value">{stats.total}</strong>
                </div>
                <div className="metric-pill-card">
                    <span className="metric-pill-label">Com WhatsApp</span>
                    <strong className="metric-pill-value active-green">{stats.withWhatsApp}</strong>
                </div>
                <div className="metric-pill-card">
                    <span className="metric-pill-label">Sem Contato</span>
                    <strong className="metric-pill-value">{stats.withoutContact}</strong>
                </div>
                {searchQuery && (
                    <div className="metric-pill-card">
                        <span className="metric-pill-label">Filtradas na Busca</span>
                        <strong className="metric-pill-value active-green">{filteredLeagues.length}</strong>
                    </div>
                )}
            </div>

            {/* Barra de Filtros e Busca */}
            <div className="section-toolbar">
                <div className="search-input-wrapper">
                    <Search size={18} className="search-icon" aria-hidden="true" />
                    <input
                        type="text"
                        placeholder="Buscar liga..."
                        value={searchQuery}
                        onChange={e => handleSearchChange(e.target.value)}
                        aria-label="Buscar ligas acadêmicas"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            className="btn-clear-search"
                            onClick={() => handleSearchChange('')}
                            aria-label="Limpar busca"
                        >
                            <X size={16} />
                        </button>
                    )}
                </div>
            </div>

            {/* Listagem */}
            {isLoading ? (
                <div className="section-loading-state">
                    <div className="spinner-mini-primary" aria-hidden="true" />
                    <span>Carregando ligas acadêmicas...</span>
                </div>
            ) : filteredLeagues.length === 0 ? (
                <div className="section-empty-state">
                    <div className="empty-icon-circle">
                        <Users size={32} />
                    </div>
                    <h3>Nenhuma liga encontrada</h3>
                    <p>
                        {searchQuery
                            ? `Nenhum resultado encontrado para "${searchQuery}".`
                            : 'Nenhuma liga acadêmica cadastrada ainda.'}
                    </p>
                    {!searchQuery && (
                        <button
                            type="button"
                            className="btn-settings-primary"
                            onClick={handleOpenCreateModal}
                            style={{ marginTop: '1rem' }}
                        >
                            <Plus size={18} />
                            <span>Cadastrar Primeira Liga</span>
                        </button>
                    )}
                </div>
            ) : (
                <>
                    <div className="leagues-modern-list">
                        {paginatedLeagues.map((league) => {
                            const waLink = formatWhatsAppLink(league.phone);
                            const initialLetter = String(league.name || 'L').charAt(0).toUpperCase();

                            return (
                                <div key={league.id} className="league-entity-card">
                                    <div className="league-card-avatar" aria-hidden="true">
                                        {initialLetter}
                                    </div>

                                    <div className="league-card-details">
                                        <h4 className="league-card-name">{league.name}</h4>
                                        <div className="league-card-contact">
                                            {waLink ? (
                                                <a
                                                    href={waLink}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="whatsapp-quick-link"
                                                    title="Conversar no WhatsApp"
                                                    aria-label={`Abrir conversa no WhatsApp com ${league.name}`}
                                                >
                                                    <MessageCircle size={13} />
                                                    <span>WhatsApp</span>
                                                </a>
                                            ) : (
                                                <span className="league-no-contact">Sem contato</span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="league-card-actions">
                                        <button
                                            type="button"
                                            className="btn-action-delete"
                                            onClick={() => onDeleteLeague(league.id, league.name)}
                                            title="Excluir liga"
                                            aria-label={`Excluir liga ${league.name}`}
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Controles de Paginação */}
                    {totalPages > 1 && (
                        <div className="pagination-bar" aria-label="Navegação da paginação">
                            <span className="pagination-status">
                                Mostrando <strong>{(safeCurrentPage - 1) * pageSize + 1}</strong> a{' '}
                                <strong>{Math.min(safeCurrentPage * pageSize, filteredLeagues.length)}</strong> de{' '}
                                <strong>{filteredLeagues.length}</strong> ligas
                            </span>

                            <div className="pagination-buttons">
                                <button
                                    type="button"
                                    className="pagination-btn"
                                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                    disabled={safeCurrentPage <= 1}
                                    aria-label="Página anterior"
                                >
                                    <ChevronLeft size={16} />
                                    <span>Anterior</span>
                                </button>

                                <span className="pagination-compact-mobile" aria-live="polite">
                                    {safeCurrentPage} / {totalPages}
                                </span>

                                <div className="pagination-pages-list desktop-only-pages">
                                    {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                                        <button
                                            key={page}
                                            type="button"
                                            className={`pagination-number-btn ${page === safeCurrentPage ? 'active' : ''}`}
                                            onClick={() => setCurrentPage(page)}
                                            aria-label={`Ir para a página ${page}`}
                                            aria-current={page === safeCurrentPage ? 'page' : undefined}
                                        >
                                            {page}
                                        </button>
                                    ))}
                                </div>

                                <button
                                    type="button"
                                    className="pagination-btn"
                                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                                    disabled={safeCurrentPage >= totalPages}
                                    aria-label="Próxima página"
                                >
                                    <span>Próxima</span>
                                    <ChevronRight size={16} />
                                </button>
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* Modal de Criação de Liga */}
            {isCreateModalOpen && (
                <div
                    className="settings-modal-overlay"
                    onClick={handleCloseCreateModal}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="modal-league-title"
                >
                    <div className="settings-modal-card" onClick={e => e.stopPropagation()}>
                        <header className="settings-modal-header">
                            <div className="modal-title-bundle">
                                <span className="modal-icon-badge primary">
                                    <Users size={20} />
                                </span>
                                <h3 id="modal-league-title">Cadastrar Nova Liga Acadêmica</h3>
                            </div>
                            <button
                                type="button"
                                className="btn-modal-close"
                                onClick={handleCloseCreateModal}
                                disabled={isCreating}
                                aria-label="Fechar modal"
                            >
                                <X size={20} />
                            </button>
                        </header>

                        <form onSubmit={handleSubmitCreate} className="settings-modal-body">
                            <div className="form-field-group">
                                <label htmlFor="league_name">Nome da Liga Acadêmica *</label>
                                <input
                                    id="league_name"
                                    type="text"
                                    placeholder="Ex: Liga de Anatomia Clínica e Cirúrgica"
                                    value={newLeagueName}
                                    onChange={e => setNewLeagueName(e.target.value)}
                                    required
                                    autoFocus
                                />
                            </div>

                            <div className="form-field-group">
                                <label htmlFor="league_phone">Contato (Telefone / WhatsApp)</label>
                                <input
                                    id="league_phone"
                                    type="text"
                                    placeholder="Ex: (11) 99999-9999"
                                    value={newLeaguePhone}
                                    onChange={e => setNewLeaguePhone(e.target.value)}
                                />
                                <span className="field-helper-text">
                                    Número do presidente ou representante da liga para contato
                                </span>
                            </div>

                            <footer className="settings-modal-footer">
                                <button
                                    type="button"
                                    className="btn-settings-secondary"
                                    onClick={handleCloseCreateModal}
                                    disabled={isCreating}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    className="btn-settings-primary"
                                    disabled={isCreating || !newLeagueName.trim()}
                                >
                                    {isCreating ? (
                                        <>
                                            <span className="spinner-mini-white" aria-hidden="true" />
                                            <span>Cadastrando...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Plus size={18} />
                                            <span>Cadastrar Liga</span>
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
