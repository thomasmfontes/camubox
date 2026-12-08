import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { dbService } from '../services/supabaseClient';
import { ChevronLeft } from 'lucide-react';
import Toast from '../components/Toast';

import { SettingsNav, MobileSettingsHub, SETTINGS_TABS } from './admin-settings/components/SettingsNav';
import { PricingSettings } from './admin-settings/components/PricingSettings';
import { CouponsSettings } from './admin-settings/components/CouponsSettings';
import { LeaguesSettings } from './admin-settings/components/LeaguesSettings';
import { AdminTeamSettings } from './admin-settings/components/AdminTeamSettings';
import { ContractSettings } from './admin-settings/components/ContractSettings';
import { ActionConfirmModal } from './admin-settings/components/ActionConfirmModal';

import './admin-settings/AdminSettings.css';

const AdminSettings = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const navigate = useNavigate();
    const tabParam = searchParams.get('tab');

    // Detect if we are on desktop or mobile
    const [isMobileScreen, setIsMobileScreen] = useState(() => {
        return typeof window !== 'undefined' ? window.innerWidth < 768 : false;
    });

    useEffect(() => {
        const handleResize = () => {
            setIsMobileScreen(window.innerWidth < 768);
        };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    // Active tab resolution:
    // If param is valid, use it. Otherwise, on desktop default to 'pricing', on mobile default to null (Hub).
    const activeTab = useMemo(() => {
        const validIds = SETTINGS_TABS.map(t => t.id);
        if (tabParam && validIds.includes(tabParam)) {
            return tabParam;
        }
        return isMobileScreen ? null : 'pricing';
    }, [tabParam, isMobileScreen]);

    // Handle tab selection with correct history behavior
    const handleSelectTab = useCallback((tabId) => {
        if (isMobileScreen) {
            // Mobile: Nível 1 (Hub) -> Nível 2 (Seção) usa PUSH para registrar no histórico
            setSearchParams({ tab: tabId });
        } else {
            // Desktop: alternância de abas usa REPLACE para não poluir o histórico
            setSearchParams({ tab: tabId }, { replace: true });
        }
    }, [isMobileScreen, setSearchParams]);

    // Handle back button on mobile: Nível 2 (Seção) -> Nível 1 (Hub)
    const handleMobileBackToHub = useCallback(() => {
        // Se houver histórico anterior no navegador, volta no histórico nativo (evita loops)
        if (window.history.state && window.history.state.idx > 0) {
            navigate(-1);
        } else {
            setSearchParams({});
        }
    }, [navigate, setSearchParams]);

    // System Config state
    const [config, setConfig] = useState({
        vl_pequeno_mensal: 25,
        vl_pequeno_trimestral: 45,
        vl_pequeno_semestral: 70,
        vl_pequeno_anual: 100,
        vl_grande_mensal: 35,
        vl_grande_trimestral: 65,
        vl_grande_semestral: 100,
        vl_grande_anual: 150,
        pc_desconto_posicao_baixa: 25,
        is_planos_curtos_habilitados: true,
        vl_taxa_troca: 20,
        nm_texto_contrato: ''
    });

    // Domain states
    const [coupons, setCoupons] = useState([]);
    const [isLoadingCoupons, setIsLoadingCoupons] = useState(false);
    const [isCreatingCoupon, setIsCreatingCoupon] = useState(false);

    const [admins, setAdmins] = useState([]);
    const [isLoadingAdmins, setIsLoadingAdmins] = useState(false);
    const [isSubmittingAdmin, setIsSubmittingAdmin] = useState(false);

    const [leagues, setLeagues] = useState([]);
    const [isLoadingLeagues, setIsLoadingLeagues] = useState(false);
    const [isCreatingLeague, setIsCreatingLeague] = useState(false);

    const [isLoadingInitial, setIsLoadingInitial] = useState(true);
    const [isSavingConfig, setIsSavingConfig] = useState(false);

    // Toast State
    const [toast, setToast] = useState(null);
    const showToast = (message, type = 'success') => {
        setToast({ message, type });
    };

    // Modal Confirmation State
    const [confirmModal, setConfirmModal] = useState({
        isOpen: false,
        title: '',
        message: '',
        type: 'confirm',
        confirmText: 'Confirmar',
        onConfirm: null,
        isProcessing: false
    });

    const closeConfirmModal = () => {
        setConfirmModal(prev => ({ ...prev, isOpen: false, isProcessing: false }));
    };

    // Fetchers
    const fetchConfig = useCallback(async () => {
        const { data, error } = await dbService.settings.get();
        if (!error && data) {
            setConfig(prev => ({ ...prev, ...data }));
        }
    }, []);

    const fetchAdmins = useCallback(async () => {
        setIsLoadingAdmins(true);
        const { data, error } = await dbService.users.getAdmins();
        if (!error && data) {
            setAdmins(data.map(u => ({
                name: String(u.nm_usuario || 'Usuário'),
                email: String(u.dc_email || ''),
                role: 'Administrador',
                id_usuario: u.id_usuario
            })));
        }
        setIsLoadingAdmins(false);
    }, []);

    const fetchLeagues = useCallback(async () => {
        setIsLoadingLeagues(true);
        const { data, error } = await dbService.leagues.getAll();
        if (!error && data) {
            setLeagues(data.map(l => {
                const user = Array.isArray(l.t_usuario) ? l.t_usuario[0] : l.t_usuario;
                const rawPhone = l.nr_telefone ?? user?.nr_celular ?? '';
                return {
                    id: l.id_liga,
                    name: String(l.nm_liga || 'Liga sem nome'),
                    phone: String(rawPhone || '')
                };
            }));
        }
        setIsLoadingLeagues(false);
    }, []);

    const fetchCoupons = useCallback(async () => {
        setIsLoadingCoupons(true);
        const { data, error } = await dbService.coupons.getAll();
        if (!error && data) {
            setCoupons(data);
        }
        setIsLoadingCoupons(false);
    }, []);

    useEffect(() => {
        const loadAll = async () => {
            setIsLoadingInitial(true);
            await Promise.all([
                fetchConfig(),
                fetchAdmins(),
                fetchLeagues(),
                fetchCoupons()
            ]);
            setIsLoadingInitial(false);
        };
        loadAll();
    }, [fetchConfig, fetchAdmins, fetchLeagues, fetchCoupons]);

    // Handlers: Pricing & Fees
    const handleSavePricing = async (updatedPrices) => {
        setIsSavingConfig(true);
        try {
            const merged = { ...config, ...updatedPrices };
            const { error } = await dbService.settings.update(merged);
            if (error) throw error;

            setConfig(merged);
            showToast('Valores e taxas atualizados com sucesso!');
        } catch (err) {
            showToast(`Erro ao salvar valores: ${err.message}`, 'error');
        } finally {
            setIsSavingConfig(false);
        }
    };

    // Handlers: Coupons
    const handleCreateCoupon = async (payload) => {
        setIsCreatingCoupon(true);
        try {
            const { error } = await dbService.coupons.create({
                ...payload,
                is_ativo: true
            });
            if (error) throw error;

            showToast(`Cupom ${payload.cd_codigo} criado com sucesso!`);
            await fetchCoupons();
            return true;
        } catch (err) {
            showToast(`Erro ao criar cupom: ${err.message}`, 'error');
            return false;
        } finally {
            setIsCreatingCoupon(false);
        }
    };

    const handleToggleCoupon = async (couponId, currentStatus) => {
        try {
            const nextStatus = !currentStatus;
            const { error } = await dbService.coupons.update(couponId, { is_ativo: nextStatus });
            if (error) throw error;

            setCoupons(prev => prev.map(c => c.id_cupom === couponId ? { ...c, is_ativo: nextStatus } : c));
            showToast(`Status do cupom atualizado para ${nextStatus ? 'Ativo' : 'Pausado'}.`);
        } catch (err) {
            showToast(`Erro ao atualizar cupom: ${err.message}`, 'error');
        }
    };

    const handleDeleteCoupon = (couponId, couponCode) => {
        setConfirmModal({
            isOpen: true,
            title: 'Excluir Cupom Promocional',
            message: `Tem certeza que deseja excluir permanentemente o cupom "${couponCode}"? Esta ação não pode ser desfeita.`,
            type: 'confirm',
            confirmText: 'Excluir Cupom',
            onConfirm: async () => {
                setConfirmModal(prev => ({ ...prev, isProcessing: true }));
                try {
                    const { error } = await dbService.coupons.delete(couponId);
                    if (error) throw error;

                    setCoupons(prev => prev.filter(c => c.id_cupom !== couponId));
                    showToast(`Cupom "${couponCode}" excluído com sucesso!`);
                    closeConfirmModal();
                } catch (err) {
                    showToast(`Erro ao excluir cupom: ${err.message}`, 'error');
                    setConfirmModal(prev => ({ ...prev, isProcessing: false }));
                }
            }
        });
    };

    // Handlers: Leagues
    const handleCreateLeague = async (name, phone) => {
        setIsCreatingLeague(true);
        try {
            const { error } = await dbService.leagues.create(name, null, phone);
            if (error) throw error;

            showToast(`Liga "${name}" cadastrada com sucesso!`);
            await fetchLeagues();
            return true;
        } catch (err) {
            showToast(`Erro ao cadastrar liga: ${err.message}`, 'error');
            return false;
        } finally {
            setIsCreatingLeague(false);
        }
    };

    const handleDeleteLeague = (leagueId, leagueName) => {
        setConfirmModal({
            isOpen: true,
            title: 'Excluir Liga Acadêmica',
            message: `Tem certeza que deseja remover a parceria com a liga "${leagueName}"?`,
            type: 'confirm',
            confirmText: 'Excluir Liga',
            onConfirm: async () => {
                setConfirmModal(prev => ({ ...prev, isProcessing: true }));
                try {
                    const { error } = await dbService.leagues.delete(leagueId);
                    if (error) throw error;

                    setLeagues(prev => prev.filter(l => l.id !== leagueId));
                    showToast(`Liga "${leagueName}" removida com sucesso!`);
                    closeConfirmModal();
                } catch (err) {
                    showToast(`Erro ao remover liga: ${err.message}`, 'error');
                    setConfirmModal(prev => ({ ...prev, isProcessing: false }));
                }
            }
        });
    };

    // Handlers: Admin Team
    const handleAddAdmin = async (email) => {
        setIsSubmittingAdmin(true);
        try {
            const { data: user, error: fetchError } = await dbService.users.getByEmail(email);
            if (fetchError || !user) {
                showToast(`O e-mail "${email}" não foi encontrado. O usuário precisa se cadastrar na CAMUBOX primeiro.`, 'error');
                return false;
            }

            const { error: updateError } = await dbService.users.updateAdminStatus(email, true);
            if (updateError) throw updateError;

            showToast(`Permissões administrativas concedidas para ${email}!`);
            await fetchAdmins();
            return true;
        } catch (err) {
            showToast(`Erro ao adicionar administrador: ${err.message}`, 'error');
            return false;
        } finally {
            setIsSubmittingAdmin(false);
        }
    };

    const handleRemoveAdmin = (email) => {
        setConfirmModal({
            isOpen: true,
            title: 'Revogar Acesso Administrativo',
            message: `Tem certeza que deseja revogar o acesso administrativo de "${email}"? O usuário deixará de ter permissões de gestão no painel.`,
            type: 'confirm',
            confirmText: 'Revogar Acesso',
            onConfirm: async () => {
                setConfirmModal(prev => ({ ...prev, isProcessing: true }));
                try {
                    const { error } = await dbService.users.updateAdminStatus(email, false);
                    if (error) throw error;

                    setAdmins(prev => prev.filter(a => a.email !== email));
                    showToast(`Acesso administrativo de "${email}" revogado com sucesso!`);
                    closeConfirmModal();
                } catch (err) {
                    showToast(`Erro ao revogar acesso: ${err.message}`, 'error');
                    setConfirmModal(prev => ({ ...prev, isProcessing: false }));
                }
            }
        });
    };

    // Handlers: Digital Contract
    const handleSaveContract = async (newText) => {
        setIsSavingConfig(true);
        try {
            const merged = { ...config, nm_texto_contrato: newText };
            const { error } = await dbService.settings.update(merged);
            if (error) throw error;

            setConfig(merged);
            showToast('Termos do contrato digital salvos com sucesso!');
        } catch (err) {
            showToast(`Erro ao salvar contrato: ${err.message}`, 'error');
        } finally {
            setIsSavingConfig(false);
        }
    };

    // Resumo para badges de navegação
    const navCounts = useMemo(() => ({
        coupons: coupons.filter(c => c.is_ativo).length,
        leagues: leagues.length,
        team: admins.length
    }), [coupons, leagues, admins]);

    // Renderizador exclusivo do conteúdo da categoria ativa
    const renderActiveTabContent = () => {
        switch (activeTab) {
            case 'pricing':
                return (
                    <PricingSettings
                        config={config}
                        onSave={handleSavePricing}
                        isSaving={isSavingConfig}
                    />
                );
            case 'coupons':
                return (
                    <CouponsSettings
                        coupons={coupons}
                        isLoading={isLoadingCoupons}
                        onCreateCoupon={handleCreateCoupon}
                        onToggleCoupon={handleToggleCoupon}
                        onDeleteCoupon={handleDeleteCoupon}
                        isCreating={isCreatingCoupon}
                    />
                );
            case 'leagues':
                return (
                    <LeaguesSettings
                        leagues={leagues}
                        isLoading={isLoadingLeagues}
                        onCreateLeague={handleCreateLeague}
                        onDeleteLeague={handleDeleteLeague}
                        isCreating={isCreatingLeague}
                    />
                );
            case 'team':
                return (
                    <AdminTeamSettings
                        admins={admins}
                        isLoading={isLoadingAdmins}
                        onAddAdmin={handleAddAdmin}
                        onRemoveAdmin={handleRemoveAdmin}
                        isSubmitting={isSubmittingAdmin}
                    />
                );
            case 'contract':
                return (
                    <ContractSettings
                        contractText={config.nm_texto_contrato}
                        onSave={handleSaveContract}
                        isSaving={isSavingConfig}
                    />
                );
            default:
                return null;
        }
    };

    return (
        <div className="admin-settings-container">
            <header className="settings-page-header">
                <h1 className="settings-page-title">Configurações do Sistema</h1>
                <p className="settings-page-subtitle">
                    Central administrativa de precificação, campanhas promocionais, parcerias e acessos.
                </p>
            </header>

            {isLoadingInitial ? (
                <div className="settings-loading-wrapper">
                    <div className="spinner-primary" aria-hidden="true" />
                    <span>Sincronizando Central de Configurações...</span>
                </div>
            ) : isMobileScreen ? (
                /* EXPERIÊNCIA MOBILE RIGOROSA EM 2 NÍVEIS (ZERO SOBREPOSIÇÃO NO JSX) */
                !activeTab ? (
                    /* NÍVEL 1: Hub com as 5 categorias */
                    <MobileSettingsHub
                        onSelectTab={handleSelectTab}
                        counts={navCounts}
                    />
                ) : (
                    /* NÍVEL 2: Conteúdo exclusivo da categoria selecionada (SEM SettingsNav no JSX) */
                    <div className="mobile-category-view">
                        <div className="mobile-back-bar">
                            <button
                                type="button"
                                className="btn-mobile-back"
                                onClick={handleMobileBackToHub}
                                aria-label="Voltar para a lista de categorias"
                            >
                                <ChevronLeft size={18} />
                                <span>Voltar para Configurações</span>
                            </button>
                        </div>
                        <main className="settings-content-panel" id={`panel-${activeTab}`} role="tabpanel">
                            {renderActiveTabContent()}
                        </main>
                    </div>
                )
            ) : (
                /* EXPERIÊNCIA DESKTOP & TABLET: Menu lateral + Painel de conteúdo */
                <div className="settings-master-layout">
                    <SettingsNav
                        activeTab={activeTab}
                        onSelectTab={handleSelectTab}
                        counts={navCounts}
                    />

                    <main className="settings-content-panel" id={`panel-${activeTab}`} role="tabpanel">
                        {renderActiveTabContent()}
                    </main>
                </div>
            )}

            {/* Modal de Confirmação para Ações Sensíveis */}
            <ActionConfirmModal
                isOpen={confirmModal.isOpen}
                title={confirmModal.title}
                message={confirmModal.message}
                type={confirmModal.type}
                confirmText={confirmModal.confirmText}
                onConfirm={confirmModal.onConfirm}
                onClose={closeConfirmModal}
                isProcessing={confirmModal.isProcessing}
            />

            {/* Notificações Toast */}
            {toast && (
                <Toast
                    message={toast.message}
                    type={toast.type}
                    onClose={() => setToast(null)}
                />
            )}
        </div>
    );
};

export default AdminSettings;
