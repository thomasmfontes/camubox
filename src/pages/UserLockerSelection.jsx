import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
    Search,
    Maximize2,
    Clock,
    CheckCircle2,
    AlertTriangle,
    Wrench,
    ChevronRight,
    Sparkles,
    Loader2,
    X,
    Lock,
    Calendar,
    TrendingDown,
    Users,
    User,
    HelpCircle,
    ShieldOff,
    Percent
} from 'lucide-react';
import { supabase, dbService } from '../services/supabaseClient';
import CustomSelect from '../components/CustomSelect';
import LockerGuideModal from '../components/LockerGuideModal';
import LockerPromoBanner from '../components/LockerPromoBanner';
import './UserLockerSelection.css';

const UserLockerSelection = ({ user }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const queryParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
    const exchangeFor = queryParams.get('exchange_for');
    const exchangeSize = queryParams.get('size');
    const oldLockerId = queryParams.get('old_id');

    const [searchTerm, setSearchTerm] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [lockers, setLockers] = useState([]);
    const [selectedLocker, setSelectedLocker] = useState(null);
    const [isPanelOpen, setIsPanelOpen] = useState(false);
    const [systemConfig, setSystemConfig] = useState(null);
    const isEconomicEnabled = Boolean(systemConfig && Number(systemConfig.pc_desconto_posicao_baixa ?? 25) > 0);
    const [filters, setFilters] = useState({
        floorId: 'All',
        sizeId: exchangeSize ? 'All' : 'All', // We will force sizeId if exchanging
        contract: 'Semestral',
        onlyEconomic: false
    });
    const [lookups, setLookups] = useState({ floors: {}, sizes: {}, statuses: {}, positions: {} });
    const [isGuideOpen, setIsGuideOpen] = useState(false);
    const [statusModal, setStatusModal] = useState(null);
    const [waitingListStatus, setWaitingListStatus] = useState(null);
    const [isProcessingWaitingList, setIsProcessingWaitingList] = useState(false);
    const [exchangeFee, setExchangeFee] = useState(20);
    const [userWaitingList, setUserWaitingList] = useState(new Map());

    useEffect(() => {
        if (exchangeSize) {
            // Find size ID from name if possible or just filter by name in useMemo
        }
    }, [exchangeSize]);

    useEffect(() => {
        const fetchData = async () => {
            setIsLoading(true);
            try {
                // Fetch in parallel
                const [lockersRes, lookupRes, configRes, rentalsRes, waitRes] = await Promise.all([
                    dbService.lockers.getAll(),
                    dbService.lockers.getLookups(),
                    dbService.lockers.getConfig(),
                    user ? dbService.rentals.getByUser(user.id_usuario) : Promise.resolve({ data: [] }),
                    user ? dbService.waitingList.getByUser(user.id_usuario) : Promise.resolve({ data: [] })
                ]);

                if (lookupRes.error) throw lookupRes.error;
                setLookups(lookupRes.data || {});

                if (!lockersRes.error && lockersRes.data) {
                    const config = configRes.data || {};
                    setSystemConfig(config);
                    setExchangeFee(config.vl_taxa_troca ?? 20);

                    // Normalize status helper
                    const normalizeStatus = (str) => {
                        if (!str) return 'disponivel';
                        const normalized = str.normalize("NFD")
                            .replace(/[\u0300-\u036f]/g, "")
                            .toLowerCase()
                            .trim()
                            .replace(/\s+/g, '-');
                        
                        // Map reservado to a specific string
                        if (normalized.includes('reservado')) return 'reservado';
                        return normalized;
                    };

                    const userActiveLockers = new Set((rentalsRes?.data || []).filter(r => r.id_status === 1).map(r => r.id_armario));
                    
                    // Sincronizar lista de espera do usuário
                    if (waitRes && waitRes.data) {
                        const waitMap = new Map();
                        waitRes.data.forEach(item => waitMap.set(item.id_armario, item.id_status));
                        setUserWaitingList(waitMap);
                    }

                    const uniqueMap = new Map();

                    lockersRes.data.forEach(l => {
                        if (l.id_armario && !uniqueMap.has(l.id_armario)) {
                            const rawNr = l.cd_armario;
                            const formattedNr = rawNr ? rawNr.toString().padStart(3, '0') : 'N/A';

                            const sizeLabel = l.dc_tamanho || l.nm_tamanho || 'Pequeno';
                            const isLarge = sizeLabel.toLowerCase() === 'grande';

                            const posLabel = (l.dc_posicao || l.nm_posicao || '')
                                .normalize("NFD")
                                .replace(/[\u0300-\u036f]/g, "")
                                .trim()
                                .toUpperCase();
                            const isLowPosition = posLabel === 'BAIXO' || posLabel.includes('BAIXO') || l.id_posicao === 4;
                            const configuredDiscount = Number(config.pc_desconto_posicao_baixa ?? 25);
                            const discountPercent = isLowPosition && configuredDiscount > 0 ? configuredDiscount : 0;
                            const isEconomic = isLowPosition && discountPercent > 0;
                            const applyDiscount = (val) => {
                                if (!val) return 0;
                                if (!discountPercent) return Number(val);
                                const discounted = Number(val) * (1 - discountPercent / 100);
                                return Math.round(discounted);
                            };

                            const origMonth = isLarge ? (config.vl_grande_mensal ?? 35) : (config.vl_pequeno_mensal ?? 25);
                            const origQuarter = isLarge ? (config.vl_grande_trimestral ?? 65) : (config.vl_pequeno_trimestral ?? 45);
                            const origSem = isLarge ? (config.vl_grande_semestral ?? 100) : (config.vl_pequeno_semestral ?? 70);
                            const origAnn = isLarge ? (config.vl_grande_anual ?? 150) : (config.vl_pequeno_anual ?? 100);

                            uniqueMap.set(l.id_armario, {
                                id: formattedNr,
                                nr: formattedNr,
                                dbId: l.id_armario,
                                localId: l.id_local,
                                sizeId: l.id_tamanho,
                                floor: l.dc_andar || l.nm_local || 'Térreo',
                                size: sizeLabel,
                                position: l.dc_posicao || l.nm_posicao || 'Não definida',
                                status: normalizeStatus((l.id_status === 3 || l.id_status === 6 || l.id_status === 7) ? l.dc_status : (l.situacao || l.dc_status || 'Disponivel')),
                                nm_liga: l.nm_liga,
                                isEconomic,
                                discountPercent,
                                priceMonth: applyDiscount(origMonth),
                                priceQuarter: applyDiscount(origQuarter),
                                priceSem: applyDiscount(origSem),
                                priceAnn: applyDiscount(origAnn),
                                origMonth,
                                origQuarter,
                                origSem,
                                origAnn,
                                isMine: userActiveLockers.has(l.id_armario)
                            });
                        }
                    });

                    const mapped = Array.from(uniqueMap.values());
                    setLockers(mapped);
                }
            } catch (err) {
                console.error('[FETCH ERROR]', err);
            } finally {
                setIsLoading(false);
            }
        };

        fetchData();
    }, [user]);

    useEffect(() => {
        if (isPanelOpen || statusModal) {
            document.body.classList.add('no-scroll');
        } else {
            document.body.classList.remove('no-scroll');
        }
        return () => {
            document.body.classList.remove('no-scroll');
        };
    }, [isPanelOpen, statusModal]);

    // Check waiting list status when modal opens
    useEffect(() => {
        const checkWaitingList = async () => {
            if (statusModal && user) {
                const { data } = await dbService.waitingList.getStatus(statusModal.dbId, user.id_usuario);
                setWaitingListStatus(data);
            } else {
                setWaitingListStatus(null);
            }
        };
        checkWaitingList();
    }, [statusModal, user]);

    const economicAvailableCount = useMemo(() => {
        const fFloorId = filters.floorId;
        const fSizeId = filters.sizeId;
        const fSearch = searchTerm.trim().toLowerCase();
        const selectedFloorName = lookups.floors?.[fFloorId];
        const selectedSizeName = lookups.sizes?.[fSizeId];

        return lockers.filter(locker => {
            if (!locker.isEconomic || locker.status !== 'disponivel') return false;

            const matchesSearch = !fSearch || locker.id.toLowerCase().includes(fSearch);

            const matchesFloor = fFloorId === 'All' ||
                locker.localId?.toString() === fFloorId.toString() ||
                (selectedFloorName && locker.floor === selectedFloorName);

            let matchesSize = fSizeId === 'All' ||
                locker.sizeId?.toString() === fSizeId.toString() ||
                (selectedSizeName && locker.size === selectedSizeName);

            if (exchangeSize) {
                matchesSize = locker.size.toLowerCase() === exchangeSize.toLowerCase();
            }

            return matchesSearch && matchesFloor && matchesSize;
        }).length;
    }, [lockers, filters.floorId, filters.sizeId, searchTerm, lookups, exchangeSize]);

    const displayLockers = useMemo(() => {
        const fFloorId = filters.floorId;
        const fSizeId = filters.sizeId;
        const fSearch = searchTerm.trim().toLowerCase();
        const fOnlyEconomic = filters.onlyEconomic;

        const selectedFloorName = lookups.floors?.[fFloorId];
        const selectedSizeName = lookups.sizes?.[fSizeId];

        return lockers
            .filter(locker => {
                const matchesSearch = !fSearch || locker.id.toLowerCase().includes(fSearch);

                const matchesFloor = fFloorId === 'All' ||
                    locker.localId?.toString() === fFloorId.toString() ||
                    (selectedFloorName && locker.floor === selectedFloorName);

                // If exchangeMode, force same size
                let matchesSize = fSizeId === 'All' ||
                    locker.sizeId?.toString() === fSizeId.toString() ||
                    (selectedSizeName && locker.size === selectedSizeName);
                
                if (exchangeSize) {
                    matchesSize = locker.size.toLowerCase() === exchangeSize.toLowerCase();
                }

                let matchesStatus = true;
                if (exchangeFor) {
                    matchesStatus = locker.status === 'disponivel';
                }

                const matchesEconomic = !fOnlyEconomic || (locker.isEconomic && locker.status === 'disponivel');

                return matchesSearch && matchesFloor && matchesSize && matchesStatus && matchesEconomic;
            })
            .sort((a, b) => (parseInt(a.nr) || 0) - (parseInt(b.nr) || 0));
    }, [lockers, filters.floorId, filters.sizeId, filters.onlyEconomic, searchTerm, lookups, exchangeSize, exchangeFor]);

    const openLockerDetails = useCallback(async (locker) => {
        // If locker is reserved, check if it's for this user (waiting list OR active payment reservation)
        if (locker.status === 'reservado' && user) {
            const [{ data: waitData }, { data: ownReservation }] = await Promise.all([
                dbService.waitingList.getStatus(locker.dbId, user.id_usuario),
                supabase
                    .from('t_locacao')
                    .select('id_locacao')
                    .eq('id_armario', locker.dbId)
                    .eq('id_usuario', user.id_usuario)
                    .eq('id_status', 5)
                    .gt('dt_expiracao_reserva', new Date().toISOString())
                    .limit(1)
                    .maybeSingle()
            ]);

            if ((waitData && waitData.id_status === 2) || ownReservation) {
                setSelectedLocker(locker);
                setIsPanelOpen(true);
                return;
            }
        }

        if (locker.status === 'disponivel') {
            setSelectedLocker(locker);
            setIsPanelOpen(true);
        } else {
            setStatusModal(locker);
        }
    }, [user]);

    // Deep-linking: Open locker details from URL parameter
    useEffect(() => {
        const lockerIdToOpen = queryParams.get('openLockerId');
        if (lockerIdToOpen && lockers.length > 0 && !statusModal && !isPanelOpen) {
            const locker = lockers.find(l => l.dbId.toString() === lockerIdToOpen.toString());
            if (locker) {
                console.log('[DeepLink] Opening locker:', lockerIdToOpen);
                openLockerDetails(locker);
            }
        }
    }, [lockers, location.search, statusModal, isPanelOpen, queryParams, openLockerDetails]);

    const handleJoinWaitingList = async () => {
        if (!statusModal || !user) return;
        setIsProcessingWaitingList(true);
        try {
            const { error } = await dbService.waitingList.join(statusModal.dbId, user.id_usuario);
            if (error) throw error;
            
            // Refresh status
            const { data } = await dbService.waitingList.getStatus(statusModal.dbId, user.id_usuario);
            setWaitingListStatus(data);
        } catch (err) {
            console.error('[WAITING LIST ERROR]', err);
            alert('Erro ao entrar na fila: ' + (err.message || 'Tente novamente.'));
        } finally {
            setIsProcessingWaitingList(false);
        }
    };

    const getStatusClass = (status) => {
        if (status === 'disponivel') return 'status-available';
        if (status === 'ocupado' || status === 'em-uso') return 'status-occupied';
        if (status === 'vistoria') return 'status-inspection';
        if (status === 'manutencao') return 'status-maintenance';
        if (status === 'reservado') return 'status-reserved';
        if (status === 'bloqueado') return 'status-blocked';
        if (status === 'liga') return 'status-liga';
        return '';
    };

    return (
        <div className="user-selection premium-theme">
            <header className="page-header">
                <div className="header-text">
                    <h1>{exchangeFor ? 'Troca de Armário' : 'Armários Disponíveis'}</h1>
                    <p>{exchangeFor ? 'Selecione o armário desejado para concluir a troca.' : 'Escolha o armário perfeito para a sua rotina.'}</p>
                </div>
                <button 
                    className="help-guide-btn" 
                    onClick={() => setIsGuideOpen(true)}
                    title="Guia de Armários"
                    aria-label="Guia de Armários"
                >
                    <HelpCircle size={20} />
                </button>
            </header>

            {!exchangeFor && (
                <LockerPromoBanner 
                    onFilterEconomic={() => setFilters(prev => ({ ...prev, onlyEconomic: true }))}
                    onResetFilter={() => setFilters(prev => ({ ...prev, onlyEconomic: false }))}
                    economicAvailableCount={economicAvailableCount}
                    isEconomicEnabled={isEconomicEnabled}
                />
            )}

            <section className="filter-bar-premium">
                <div className="search-group">
                    <Search className="search-icon" size={20} />
                    <input
                        type="text"
                        placeholder="Pesquisar por número do armário..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>

                <CustomSelect
                    icon={<Search size={18} />}
                    label="Andar"
                    value={filters.floorId}
                    options={{ 'All': 'Todos os Andares', ...lookups.floors }}
                    onChange={(val) => setFilters({ ...filters, floorId: val })}
                />

                <CustomSelect
                    icon={<Maximize2 size={18} />}
                    label="Tamanho"
                    value={filters.sizeId}
                    options={exchangeSize ? { 'same': `Apenas ${exchangeSize}` } : { 'All': 'Todos os Tamanhos', ...lookups.sizes }}
                    onChange={(val) => setFilters({ ...filters, sizeId: val })}
                    disabled={!!exchangeSize}
                />

                {isEconomicEnabled && (
                    <button
                        type="button"
                        className={`btn-economic-filter ${filters.onlyEconomic ? 'active' : ''}`}
                        onClick={() => setFilters(prev => ({ ...prev, onlyEconomic: !prev.onlyEconomic }))}
                        title="Ver armários da fileira inferior com desconto da Linha Econômica"
                    >
                        <span className="trigger-icon">
                            <Percent size={18} />
                        </span>
                        <span className="trigger-text">
                            Linha Econômica
                        </span>
                        <span className="economic-badge-count">
                            {economicAvailableCount}
                        </span>
                    </button>
                )}
            </section>

            <div className="matrix-container">
                {isLoading ? (
                    <div className="locker-wall locker-wall-skeleton" aria-busy="true" aria-label="Carregando armários">
                        {Array.from({ length: 24 }).map((_, idx) => (
                            <div key={idx} className="locker-unit locker-unit-skeleton skeleton-shimmer" aria-hidden="true" />
                        ))}
                    </div>
                ) : (
                    <div className="locker-wall">
                        {displayLockers.length > 0 ? (
                            displayLockers.map((locker) => (
                                <button
                                    key={locker.dbId}
                                    className={`locker-unit ${getStatusClass(locker.status)} ${selectedLocker?.id === locker.id ? 'active' : ''} ${userWaitingList.has(locker.dbId) ? 'is-waiting-mine' : ''} ${locker.isEconomic ? 'is-economic-unit' : ''}`}
                                    onClick={() => openLockerDetails(locker)}
                                >
                                    {locker.isEconomic && locker.status === 'disponivel' && !userWaitingList.has(locker.dbId) && (
                                        <div className="unit-corner-economic" title={`Linha Econômica: ${locker.discountPercent}% OFF`}>
                                            <Percent size={11} strokeWidth={2.6} />
                                        </div>
                                    )}
                                    <span className="unit-number">{locker.id}</span>
                                    {userWaitingList.has(locker.dbId) && <Calendar size={14} className="unit-icon-mine" />}
                                    {locker.status === 'ocupado' && !userWaitingList.has(locker.dbId) && <Lock size={12} className="unit-icon" />}
                                    {locker.status === 'reservado' && !userWaitingList.has(locker.dbId) && <Calendar size={12} className="unit-icon" />}
                                    {locker.status === 'vistoria' && <Clock size={12} className="unit-icon" />}
                                    {locker.status === 'manutencao' && <Wrench size={12} className="unit-icon" />}
                                    {locker.status === 'bloqueado' && <ShieldOff size={14} className="unit-icon" />}
                                    {locker.status === 'liga' && <Users size={14} className="unit-icon" />}
                                </button>
                            ))
                        ) : (
                            <div className="empty-state-premium">
                                <div className="empty-state-icon">
                                    <Search size={48} />
                                </div>
                                <div className="empty-state-content">
                                    <h3>Nenhum armário encontrado</h3>
                                    <p>Não encontramos unidades com os filtros selecionados. Tente ajustar sua busca ou limpar os filtros.</p>
                                    <button
                                        className="btn-reset-filters"
                                        onClick={() => {
                                            setFilters({ floorId: 'All', sizeId: 'All', contract: 'Semestral', onlyEconomic: false });
                                            setSearchTerm('');
                                        }}
                                    >
                                        Limpar todos os filtros
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Selection Drawer / Side Panel */}
            <div className={`selection-drawer-overlay ${isPanelOpen ? 'open' : ''}`} onClick={() => setIsPanelOpen(false)}>
                <div className="selection-drawer" onClick={e => e.stopPropagation()}>
                    {selectedLocker && (
                        <>
                            <header className="drawer-header">
                                <div className="drawer-header-main">
                                    <div className="drawer-badge">ARMÁRIO #{selectedLocker.id}</div>
                                    <h2>Detalhes do Armário</h2>
                                </div>
                                <button className="close-drawer-btn" onClick={() => setIsPanelOpen(false)}>
                                    <X size={20} />
                                </button>
                            </header>

                            <div className="drawer-content">
                                {selectedLocker.status === 'reservado' && (
                                    <div className="info-card-premium pink" style={{ marginBottom: '1.5rem' }}>
                                        <Sparkles size={18} />
                                        <div className="info-content">
                                            <h4>Unidade Reservada para Você!</h4>
                                            <p>Este armário foi liberado da fila de espera e está aguardando sua contratação.</p>
                                            {waitingListStatus?.dt_expiracao_reserva && (
                                                <p style={{ marginTop: '0.5rem', fontWeight: 'bold' }}>
                                                    Você tem até {new Date(waitingListStatus.dt_expiracao_reserva).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} para concluir o pagamento.
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                )}

                                <div className="drawer-section">
                                    <h3 className="section-title">Localização e Specs</h3>
                                    <div className="specs-grid">
                                        <div className="spec-item">
                                            <div className="spec-info">
                                                <label>Andar</label>
                                                <span>{selectedLocker.floor}</span>
                                            </div>
                                        </div>
                                        <div className="spec-item">
                                            <Maximize2 size={18} className="spec-icon" />
                                            <div className="spec-info">
                                                <label>Tamanho</label>
                                                <span>{selectedLocker.size}</span>
                                            </div>
                                        </div>
                                        <div className="spec-item">
                                            <Search size={18} className="spec-icon" />
                                            <div className="spec-info">
                                                <label>Posição</label>
                                                <span>{selectedLocker.position}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {!exchangeFor && (
                                    <div className="drawer-section">
                                        <div className="plans-header-row">
                                            <h3 className="section-title">Planos Disponíveis</h3>
                                            {selectedLocker.isEconomic && (
                                                <span 
                                                    className="badge-economic-discount"
                                                    title={`Linha Econômica: ${selectedLocker.discountPercent}% de desconto já aplicado`}
                                                >
                                                    {selectedLocker.discountPercent}% OFF
                                                </span>
                                            )}
                                        </div>
                                        <div className="contract-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}>
                                            {systemConfig?.is_planos_curtos_habilitados !== false && (
                                                <>
                                                    <div
                                                        className={`plan-card ${filters.contract === 'Mensal' ? 'active' : ''}`}
                                                        onClick={() => setFilters({ ...filters, contract: 'Mensal' })}
                                                    >
                                                        <div className="plan-selection-info">
                                                            <span className="plan-name">Mensal</span>
                                                            <div className="plan-price-info">
                                                                <span className="currency">R$</span>
                                                                <span className="amount">{selectedLocker.priceMonth}</span>
                                                            </div>
                                                        </div>
                                                        <div className="plan-radio" />
                                                    </div>

                                                    <div
                                                        className={`plan-card ${filters.contract === 'Trimestral' ? 'active' : ''}`}
                                                        onClick={() => setFilters({ ...filters, contract: 'Trimestral' })}
                                                    >
                                                        <div className="plan-selection-info">
                                                            <span className="plan-name">Trimestral</span>
                                                            <div className="plan-price-info">
                                                                <span className="currency">R$</span>
                                                                <span className="amount">{selectedLocker.priceQuarter}</span>
                                                            </div>
                                                        </div>
                                                        <div className="plan-radio" />
                                                    </div>
                                                </>
                                            )}

                                            <div
                                                className={`plan-card ${filters.contract === 'Semestral' ? 'active' : ''}`}
                                                onClick={() => setFilters({ ...filters, contract: 'Semestral' })}
                                            >
                                                <div className="plan-selection-info">
                                                    <span className="plan-name">Semestral</span>
                                                    <div className="plan-price-info">
                                                        <span className="currency">R$</span>
                                                        <span className="amount">{selectedLocker.priceSem}</span>
                                                    </div>
                                                </div>
                                                <div className="plan-radio" />
                                            </div>

                                            <div
                                                className={`plan-card ${filters.contract === 'Anual' ? 'active' : ''}`}
                                                onClick={() => setFilters({ ...filters, contract: 'Anual' })}
                                            >
                                                <div className="plan-selection-info">
                                                    <span className="plan-name">Anual</span>
                                                    <div className="plan-price-info">
                                                        <span className="currency">R$</span>
                                                        <span className="amount">{selectedLocker.priceAnn}</span>
                                                    </div>
                                                </div>
                                                <div className="plan-radio" />
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {exchangeFor && (
                                    <div className="drawer-section info-exchange">
                                        <div className="info-card-premium blue">
                                            <Clock size={18} />
                                            <div className="info-content">
                                                <h4>Taxa de Troca: {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(exchangeFee)}</h4>
                                                <p>Ao confirmar, seu armário atual será liberado para vistoria e o novo será ativado instantaneamente.</p>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <footer className="drawer-footer">
                                <button
                                    className="confirm-selection-btn"
                                    disabled={selectedLocker.status !== 'disponivel' && selectedLocker.status !== 'reservado'}
                                    onClick={() => {
                                        if (exchangeFor) {
                                            navigate('/dashboard/checkout/payment', {
                                                state: {
                                                    locker: selectedLocker,
                                                    type: 'exchange',
                                                    exchangeInfo: {
                                                        rentalId: exchangeFor,
                                                        oldLockerId: oldLockerId,
                                                        fee: exchangeFee
                                                    }
                                                }
                                            });
                                        } else {
                                            const selectedPrice = (function() {
                                                if (filters.contract === 'Mensal') return selectedLocker.priceMonth;
                                                if (filters.contract === 'Trimestral') return selectedLocker.priceQuarter;
                                                if (filters.contract === 'Anual') return selectedLocker.priceAnn;
                                                return selectedLocker.priceSem;
                                            })();

                                            navigate('/dashboard/checkout/contract', {
                                                state: {
                                                    locker: {
                                                        ...selectedLocker,
                                                        plan: filters.contract,
                                                        selectedPrice: selectedPrice,
                                                        isEconomic: selectedLocker.isEconomic,
                                                        discountPercent: selectedLocker.discountPercent
                                                    }
                                                }
                                            });
                                        }
                                    }}
                                >
                                    {(selectedLocker.status === 'disponivel' || selectedLocker.status === 'reservado') 
                                        ? (exchangeFor ? 'Confirmar Troca' : 'Prosseguir para o Contrato') 
                                        : 'Unidade Indisponível'}
                                    <ChevronRight size={20} />
                                </button>
                            </footer>
                        </>
                    )}
                </div>
            </div>

            {/* Status Modal for non-available lockers */}
            {statusModal && (
                <div className="status-modal-overlay" onClick={() => setStatusModal(null)}>
                    <div className="status-modal" onClick={e => e.stopPropagation()}>
                        <div className={`status-modal-icon ${getStatusClass(statusModal.status)}`}>
                            {statusModal.status === 'ocupado' && <Lock size={40} />}
                            {statusModal.status === 'reservado' && <Calendar size={40} />}
                            {statusModal.status === 'vistoria' && <Clock size={40} />}
                            {statusModal.status === 'manutencao' && <Wrench size={40} />}
                            {statusModal.status === 'bloqueado' && <ShieldOff size={40} />}
                            {statusModal.status === 'liga' && <Users size={40} />}
                        </div>
                        <h2>Armário {statusModal.id}</h2>
                        <p className="status-modal-message">
                            {statusModal.isMine && 'Este é o seu armário atual. Você pode gerenciá-lo através da aba Meus Armários.'}
                            {!statusModal.isMine && statusModal.status === 'ocupado' && 'Esta unidade já está ocupada por outro aluno para o período selecionado.'}
                            {!statusModal.isMine && statusModal.status === 'reservado' && 'Esta unidade está reservada temporariamente para outro aluno (pagamento em andamento ou fila de espera).'}
                            {!statusModal.isMine && statusModal.status === 'vistoria' && 'Unidade em processo de vistoria. Estará disponível em breve.'}
                            {!statusModal.isMine && statusModal.status === 'manutencao' && 'Unidade em manutenção técnica no momento.'}
                            {!statusModal.isMine && statusModal.status === 'bloqueado' && 'Esta unidade está reservada para uso da CAMU.'}
                            {!statusModal.isMine && statusModal.status === 'liga' && (statusModal.nm_liga ? `Esta unidade está reservada para a liga: ${statusModal.nm_liga}.` : 'Esta unidade está reservada para uma Liga Acadêmica.')}
                        </p>

                        {(statusModal.isMine || ((statusModal.status === 'ocupado' || statusModal.status === 'reservado') && statusModal.size?.toLowerCase() === 'grande')) && (
                            <div className="waiting-list-container">
                                {statusModal.isMine ? (
                                    <button 
                                        className="btn-waiting-list" 
                                        onClick={() => {
                                            setStatusModal(null);
                                            navigate('/dashboard/my-locker');
                                        }}
                                    >
                                        <User size={16} />
                                        Ir para Meus Armários
                                    </button>
                                ) : (
                                    waitingListStatus ? (
                                        <div className="waiting-list-status">
                                            <CheckCircle2 size={18} />
                                            {waitingListStatus.id_status === 1 
                                                ? 'Você está na fila de espera!' 
                                                : `Reserva ativa para você! (Vence em: ${new Date(waitingListStatus.dt_expiracao_reserva).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })})`}
                                        </div>
                                    ) : (
                                        <button 
                                            className="btn-waiting-list" 
                                            onClick={handleJoinWaitingList}
                                            disabled={isProcessingWaitingList}
                                        >
                                            {isProcessingWaitingList ? <Loader2 size={18} className="spinner" /> : <Clock size={16} />}
                                            Entrar na Fila de Espera
                                        </button>
                                    )
                                )}
                            </div>
                        )}

                        <button className="status-modal-close" onClick={() => setStatusModal(null)} style={{ marginTop: '1rem' }}>
                            Entendido
                        </button>
                    </div>
                </div>
            )}

            <LockerGuideModal 
                isOpen={isGuideOpen} 
                onClose={() => setIsGuideOpen(false)} 
                isAdmin={false}
            />
        </div>
    );
};

export default UserLockerSelection;
