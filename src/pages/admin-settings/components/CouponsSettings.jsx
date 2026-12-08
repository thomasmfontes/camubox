import React, { useState, useMemo } from 'react';
import { Plus, Search, Tag, Trash2, ToggleLeft, ToggleRight, X } from 'lucide-react';

export const CouponsSettings = ({
    coupons,
    isLoading,
    onCreateCoupon,
    onToggleCoupon,
    onDeleteCoupon,
    isCreating
}) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'PAUSED'
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

    // Form state strictly aligned with dbService.coupons.create payload
    const [newCoupon, setNewCoupon] = useState({
        cd_codigo: '',
        ds_descricao: '',
        tp_desconto: 'PORCENTAGEM',
        vl_desconto: '',
        dt_validade: '',
        nr_limite_usos: ''
    });

    const filteredCoupons = useMemo(() => {
        return coupons.filter(c => {
            const matchesSearch =
                String(c.cd_codigo || '').toLowerCase().includes(searchQuery.toLowerCase().trim()) ||
                String(c.ds_descricao || '').toLowerCase().includes(searchQuery.toLowerCase().trim());

            if (!matchesSearch) return false;

            if (statusFilter === 'ACTIVE') return Boolean(c.is_ativo);
            if (statusFilter === 'PAUSED') return !c.is_ativo;
            return true;
        });
    }, [coupons, searchQuery, statusFilter]);

    const activeCount = useMemo(() => coupons.filter(c => c.is_ativo).length, [coupons]);
    const totalUses = useMemo(() => coupons.reduce((acc, c) => acc + (c.nr_usos_atuais || 0), 0), [coupons]);

    const handleOpenCreateModal = () => {
        setNewCoupon({
            cd_codigo: '',
            ds_descricao: '',
            tp_desconto: 'PORCENTAGEM',
            vl_desconto: '',
            dt_validade: '',
            nr_limite_usos: ''
        });
        setIsCreateModalOpen(true);
    };

    const handleCloseCreateModal = () => {
        if (!isCreating) {
            setIsCreateModalOpen(false);
        }
    };

    const handleSubmitCreate = async (e) => {
        e.preventDefault();
        const code = newCoupon.cd_codigo.trim().toUpperCase();
        const discountVal = parseFloat(newCoupon.vl_desconto);

        if (!code) {
            alert('Por favor, informe o código do cupom.');
            return;
        }

        if (isNaN(discountVal) || discountVal <= 0) {
            alert('O valor do desconto deve ser um número maior que zero.');
            return;
        }

        if (newCoupon.tp_desconto === 'PORCENTAGEM' && discountVal > 100) {
            alert('O desconto percentual não pode ultrapassar 100%.');
            return;
        }

        const success = await onCreateCoupon({
            cd_codigo: code,
            ds_descricao: newCoupon.ds_descricao.trim() || null,
            tp_desconto: newCoupon.tp_desconto,
            vl_desconto: discountVal,
            dt_validade: newCoupon.dt_validade ? new Date(newCoupon.dt_validade).toISOString() : null,
            nr_limite_usos: newCoupon.nr_limite_usos ? parseInt(newCoupon.nr_limite_usos, 10) : null
        });

        if (success) {
            setIsCreateModalOpen(false);
        }
    };

    return (
        <div className="settings-section-container">
            <div className="section-panel-header">
                <div>
                    <h2 className="section-panel-title">Cupons Promocionais</h2>
                    <p className="section-panel-subtitle">
                        Gerencie cupons de desconto, limite de utilização e campanhas promocionais ativas.
                    </p>
                </div>
                <button
                    type="button"
                    className="btn-settings-primary"
                    onClick={handleOpenCreateModal}
                >
                    <Plus size={18} />
                    <span>Novo Cupom</span>
                </button>
            </div>

            {/* Métricas Rápidas */}
            <div className="metrics-summary-row coupons-metrics-row">
                <div className="metric-pill-card">
                    <span className="metric-pill-label">Cadastrados</span>
                    <strong className="metric-pill-value">{coupons.length}</strong>
                </div>
                <div className="metric-pill-card">
                    <span className="metric-pill-label">Ativos</span>
                    <strong className="metric-pill-value active-green">{activeCount}</strong>
                </div>
                <div className="metric-pill-card">
                    <span className="metric-pill-label">Usos</span>
                    <strong className="metric-pill-value">{totalUses}</strong>
                </div>
            </div>

            {/* Barra de Filtros e Busca */}
            <div className="section-toolbar">
                <div className="search-input-wrapper">
                    <Search size={18} className="search-icon" aria-hidden="true" />
                    <input
                        type="text"
                        placeholder="Buscar cupom..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        aria-label="Buscar cupons promocionais"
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

                <div className="filter-button-group" role="group" aria-label="Filtrar por status">
                    <button
                        type="button"
                        className={`filter-btn ${statusFilter === 'ALL' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('ALL')}
                    >
                        Todos ({coupons.length})
                    </button>
                    <button
                        type="button"
                        className={`filter-btn ${statusFilter === 'ACTIVE' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('ACTIVE')}
                    >
                        Ativos ({activeCount})
                    </button>
                    <button
                        type="button"
                        className={`filter-btn ${statusFilter === 'PAUSED' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('PAUSED')}
                    >
                        Pausados ({coupons.length - activeCount})
                    </button>
                </div>
            </div>

            {/* Conteúdo: Tabela no Desktop e Cards no Mobile */}
            {isLoading ? (
                <div className="section-loading-state">
                    <div className="spinner-mini-primary" aria-hidden="true" />
                    <span>Carregando cupons...</span>
                </div>
            ) : filteredCoupons.length === 0 ? (
                <div className="section-empty-state">
                    <div className="empty-icon-circle">
                        <Tag size={32} />
                    </div>
                    <h3>Nenhum cupom encontrado</h3>
                    <p>
                        {searchQuery || statusFilter !== 'ALL'
                            ? 'Nenhum cupom corresponde aos filtros aplicados.'
                            : 'Cadastre seu primeiro cupom para iniciar campanhas promocionais.'}
                    </p>
                    {!searchQuery && statusFilter === 'ALL' && (
                        <button
                            type="button"
                            className="btn-settings-primary"
                            onClick={handleOpenCreateModal}
                            style={{ marginTop: '1rem' }}
                        >
                            <Plus size={18} />
                            <span>Criar Primeiro Cupom</span>
                        </button>
                    )}
                </div>
            ) : (
                <>
                    {/* Visualização Desktop: Tabela Compacta */}
                    <div className="coupons-table-wrapper desktop-only-view">
                        <table className="coupons-compact-table" aria-label="Tabela de cupons promocionais">
                            <thead>
                                <tr>
                                    <th scope="col">Código</th>
                                    <th scope="col">Desconto / Campanha</th>
                                    <th scope="col">Utilizações</th>
                                    <th scope="col">Validade</th>
                                    <th scope="col">Situação</th>
                                    <th scope="col" style={{ textAlign: 'right' }}>Ações</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredCoupons.map((coupon) => {
                                    const isExpired = coupon.dt_validade && new Date(coupon.dt_validade) < new Date();
                                    const isLimitReached = coupon.nr_limite_usos && (coupon.nr_usos_atuais || 0) >= coupon.nr_limite_usos;

                                    return (
                                        <tr key={coupon.id_cupom} className={!coupon.is_ativo ? 'row-paused' : ''}>
                                            <td className="cell-code">
                                                <span className="coupon-code-badge">{coupon.cd_codigo}</span>
                                            </td>
                                            <td className="cell-discount">
                                                <strong>
                                                    {coupon.tp_desconto === 'PORCENTAGEM'
                                                        ? `${coupon.vl_desconto}% OFF`
                                                        : `R$ ${Number(coupon.vl_desconto).toFixed(2)} OFF`}
                                                </strong>
                                                {coupon.ds_descricao && (
                                                    <span className="table-subtext">{coupon.ds_descricao}</span>
                                                )}
                                            </td>
                                            <td className="cell-uses">
                                                <span>
                                                    {coupon.nr_usos_atuais || 0}
                                                    {coupon.nr_limite_usos ? ` / ${coupon.nr_limite_usos}` : ' (ilimitado)'}
                                                </span>
                                                {isLimitReached && (
                                                    <span className="table-status-pill warning">Esgotado</span>
                                                )}
                                            </td>
                                            <td className="cell-validity">
                                                {coupon.dt_validade ? (
                                                    <span className={isExpired ? 'text-expired' : ''}>
                                                        {new Date(coupon.dt_validade).toLocaleDateString('pt-BR')}
                                                        {isExpired && ' (Expirado)'}
                                                    </span>
                                                ) : (
                                                    <span className="text-muted-dash">—</span>
                                                )}
                                            </td>
                                            <td className="cell-status">
                                                <span className={`coupon-status-tag ${coupon.is_ativo ? 'active' : 'paused'}`}>
                                                    {coupon.is_ativo ? 'Ativo' : 'Pausado'}
                                                </span>
                                            </td>
                                            <td className="cell-actions" style={{ textAlign: 'right' }}>
                                                <div className="table-actions-inline">
                                                    <button
                                                        type="button"
                                                        className={`btn-action-toggle ${coupon.is_ativo ? 'active' : ''}`}
                                                        onClick={() => onToggleCoupon(coupon.id_cupom, coupon.is_ativo)}
                                                        title={coupon.is_ativo ? 'Pausar cupom' : 'Ativar cupom'}
                                                        aria-label={coupon.is_ativo ? `Pausar cupom ${coupon.cd_codigo}` : `Ativar cupom ${coupon.cd_codigo}`}
                                                    >
                                                        {coupon.is_ativo ? <ToggleRight size={22} /> : <ToggleLeft size={22} />}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="btn-action-delete"
                                                        onClick={() => onDeleteCoupon(coupon.id_cupom, coupon.cd_codigo)}
                                                        title="Excluir cupom"
                                                        aria-label={`Excluir cupom ${coupon.cd_codigo}`}
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Visualização Mobile: Cards Táteis */}
                    <div className="coupons-card-list mobile-only-view">
                        {filteredCoupons.map((coupon) => {
                            const isExpired = coupon.dt_validade && new Date(coupon.dt_validade) < new Date();
                            const isLimitReached = coupon.nr_limite_usos && (coupon.nr_usos_atuais || 0) >= coupon.nr_limite_usos;

                            return (
                                <div
                                    key={coupon.id_cupom}
                                    className={`coupon-entity-card ${!coupon.is_ativo ? 'paused' : ''}`}
                                >
                                    {/* Linha 1: Código + Status + Switch de Ativação */}
                                    <div className="coupon-card-header">
                                        <div className="coupon-code-group">
                                            <span className="coupon-code-badge">{coupon.cd_codigo}</span>
                                            <span className={`coupon-status-tag ${coupon.is_ativo ? 'active' : 'paused'}`}>
                                                {coupon.is_ativo ? 'Ativo' : 'Pausado'}
                                            </span>
                                            {isExpired && (
                                                <span className="coupon-warning-tag">Expirado</span>
                                            )}
                                            {isLimitReached && (
                                                <span className="coupon-warning-tag">Esgotado</span>
                                            )}
                                        </div>

                                        <button
                                            type="button"
                                            className={`btn-action-toggle ${coupon.is_ativo ? 'active' : ''}`}
                                            onClick={() => onToggleCoupon(coupon.id_cupom, coupon.is_ativo)}
                                            title={coupon.is_ativo ? 'Pausar cupom' : 'Ativar cupom'}
                                            aria-label={coupon.is_ativo ? `Pausar cupom ${coupon.cd_codigo}` : `Ativar cupom ${coupon.cd_codigo}`}
                                        >
                                            {coupon.is_ativo ? <ToggleRight size={28} /> : <ToggleLeft size={28} />}
                                        </button>
                                    </div>

                                    {/* Linha 2: Valor do Desconto e Descrição clara abaixo */}
                                    <div className="coupon-card-body">
                                        <div className="coupon-discount-value">
                                            {coupon.tp_desconto === 'PORCENTAGEM'
                                                ? `${coupon.vl_desconto}% OFF`
                                                : `R$ ${Number(coupon.vl_desconto).toFixed(2)} OFF`}
                                        </div>
                                        {coupon.ds_descricao && (
                                            <p className="coupon-description-text">
                                                {coupon.ds_descricao}
                                            </p>
                                        )}
                                    </div>

                                    {/* Linha 3: Metadados na esquerda e Lixeira na direita */}
                                    <div className="coupon-card-footer">
                                        <div className="coupon-meta-list">
                                            <span className="coupon-meta-pill">
                                                <strong>Usos:</strong> {coupon.nr_usos_atuais || 0}{coupon.nr_limite_usos ? ` / ${coupon.nr_limite_usos}` : ' (ilimitado)'}
                                            </span>
                                            {coupon.dt_validade && (
                                                <span className="coupon-meta-pill">
                                                    <strong>Validade:</strong> {new Date(coupon.dt_validade).toLocaleDateString('pt-BR')}
                                                </span>
                                            )}
                                        </div>

                                        <button
                                            type="button"
                                            className="btn-action-delete"
                                            onClick={() => onDeleteCoupon(coupon.id_cupom, coupon.cd_codigo)}
                                            title="Excluir cupom"
                                            aria-label={`Excluir cupom ${coupon.cd_codigo}`}
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </>
            )}

            {/* Modal de Criação de Cupom */}
            {isCreateModalOpen && (
                <div
                    className="settings-modal-overlay"
                    onClick={handleCloseCreateModal}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="modal-coupon-title"
                >
                    <div className="settings-modal-card" onClick={e => e.stopPropagation()}>
                        <header className="settings-modal-header">
                            <div className="modal-title-bundle">
                                <span className="modal-icon-badge gold">
                                    <Tag size={20} />
                                </span>
                                <h3 id="modal-coupon-title">Criar Novo Cupom Promocional</h3>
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
                                <label htmlFor="coupon_code">Código do Cupom *</label>
                                <input
                                    id="coupon_code"
                                    type="text"
                                    placeholder="Ex: CALOURO15"
                                    value={newCoupon.cd_codigo}
                                    onChange={e => setNewCoupon({ ...newCoupon, cd_codigo: e.target.value.toUpperCase() })}
                                    style={{ textTransform: 'uppercase', fontWeight: 600, letterSpacing: '1px' }}
                                    required
                                    autoFocus
                                />
                                <span className="field-helper-text">Será convertido automaticamente para maiúsculas</span>
                            </div>

                            <div className="form-row-two-columns">
                                <div className="form-field-group">
                                    <label htmlFor="coupon_type">Tipo de Desconto *</label>
                                    <select
                                        id="coupon_type"
                                        value={newCoupon.tp_desconto}
                                        onChange={e => setNewCoupon({ ...newCoupon, tp_desconto: e.target.value })}
                                        className="settings-select-input"
                                    >
                                        <option value="PORCENTAGEM">Porcentagem (%)</option>
                                        <option value="VALOR_FIXO">Valor Fixo (R$)</option>
                                    </select>
                                </div>

                                <div className="form-field-group">
                                    <label htmlFor="coupon_val">
                                        Valor {newCoupon.tp_desconto === 'PORCENTAGEM' ? '(%)' : '(R$)'} *
                                    </label>
                                    <div className="input-currency-box">
                                        <span className="currency-prefix">
                                            {newCoupon.tp_desconto === 'PORCENTAGEM' ? '%' : 'R$'}
                                        </span>
                                        <input
                                            id="coupon_val"
                                            type="number"
                                            step={newCoupon.tp_desconto === 'PORCENTAGEM' ? '1' : '0.01'}
                                            min="0.01"
                                            placeholder={newCoupon.tp_desconto === 'PORCENTAGEM' ? '15' : '20,00'}
                                            value={newCoupon.vl_desconto}
                                            onChange={e => setNewCoupon({ ...newCoupon, vl_desconto: e.target.value })}
                                            required
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="form-row-two-columns">
                                <div className="form-field-group">
                                    <label htmlFor="coupon_limit">Limite de Usos (Opcional)</label>
                                    <input
                                        id="coupon_limit"
                                        type="number"
                                        min="1"
                                        placeholder="Ilimitado"
                                        value={newCoupon.nr_limite_usos}
                                        onChange={e => setNewCoupon({ ...newCoupon, nr_limite_usos: e.target.value })}
                                    />
                                    <span className="field-helper-text">Deixe em branco para uso livre</span>
                                </div>

                                <div className="form-field-group">
                                    <label htmlFor="coupon_validity">Data de Validade (Opcional)</label>
                                    <input
                                        id="coupon_validity"
                                        type="date"
                                        value={newCoupon.dt_validade}
                                        onChange={e => setNewCoupon({ ...newCoupon, dt_validade: e.target.value })}
                                    />
                                    <span className="field-helper-text">Expiração do cupom</span>
                                </div>
                            </div>

                            <div className="form-field-group">
                                <label htmlFor="coupon_desc">Descrição ou Campanha (Opcional)</label>
                                <input
                                    id="coupon_desc"
                                    type="text"
                                    placeholder="Ex: Campanha de boas-vindas aos calouros de 2026"
                                    value={newCoupon.ds_descricao}
                                    onChange={e => setNewCoupon({ ...newCoupon, ds_descricao: e.target.value })}
                                />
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
                                    disabled={isCreating || !newCoupon.cd_codigo.trim() || !newCoupon.vl_desconto}
                                >
                                    {isCreating ? (
                                        <>
                                            <span className="spinner-mini-white" aria-hidden="true" />
                                            <span>Cadastrando...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Plus size={18} />
                                            <span>Criar Cupom</span>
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
