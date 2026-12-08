import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
    Calendar,
    ArrowRight,
    ChevronLeft,
    FileText,
    Check,
    CheckCircle2,
    ExternalLink,
    X,
    Info,
    Layers
} from 'lucide-react';
import { dbService } from '../services/supabaseClient';
import './DigitalContract.css';

const DigitalContract = () => {
    const navigate = useNavigate();
    const [accepted, setAccepted] = useState(false);
    const [contractText, setContractText] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [isTermsModalOpen, setIsTermsModalOpen] = useState(false);
    const [systemConfig, setSystemConfig] = useState(null);

    useEffect(() => {
        const fetchConfig = async () => {
            setIsLoading(true);
            const { data, error } = await dbService.lockers.getConfig();
            if (!error && data) {
                setContractText(data.nm_texto_contrato || 'Termos de uso não configurados.');
                setSystemConfig(data);
            }
            setIsLoading(false);
        };
        fetchConfig();
    }, []);

    // Manage scroll lock and Escape key for terms modal
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && isTermsModalOpen) {
                setIsTermsModalOpen(false);
            }
        };

        if (isTermsModalOpen) {
            document.body.style.overflow = 'hidden';
            window.addEventListener('keydown', handleKeyDown);
        } else {
            document.body.style.overflow = '';
        }

        return () => {
            document.body.style.overflow = '';
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isTermsModalOpen]);

    const { state } = useLocation();

    useEffect(() => {
        if (!state?.locker) {
            navigate('/dashboard/lockers', { replace: true });
        }
    }, [state?.locker, navigate]);

    const selectedLocker = state?.locker || {
        id: '000',
        floor: 'Não informado',
        size: 'N/A',
        priceSem: 0,
        priceAnn: 0,
        plan: 'semestral'
    };

    const planType = (selectedLocker.plan || 'semestral').toLowerCase();
    const isMonthly = planType === 'mensal';
    const isQuarterly = planType === 'trimestral';
    const isSemestral = planType === 'semestral';
    const isAnnual = planType === 'anual';

    const price = selectedLocker.selectedPrice !== undefined
        ? selectedLocker.selectedPrice
        : isMonthly
            ? selectedLocker.priceMonth
            : isQuarterly
                ? selectedLocker.priceQuarter
                : isAnnual
                    ? selectedLocker.priceAnn
                    : selectedLocker.priceSem;

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentSemester = now.getMonth() < 6 ? 1 : 2;
    const academicPeriod = isSemestral
        ? `${currentYear}.${currentSemester}`
        : currentSemester === 1
            ? `${currentYear}.1 / ${currentYear}.2`
            : `${currentYear}.2 / ${currentYear + 1}.1`;

    const getPlanName = () => {
        if (isMonthly) return 'Mensal';
        if (isQuarterly) return 'Trimestral';
        if (isAnnual) return 'Anual';
        return 'Semestral';
    };

    // Organized duration vs academic term identifier
    const durationLabel = isMonthly 
        ? '30 dias de locação' 
        : isQuarterly 
            ? '90 dias de locação' 
            : isAnnual 
                ? '12 meses de locação' 
                : '6 meses de locação';

    const periodLabel = (isSemestral || isAnnual) 
        ? (isSemestral ? `Semestre ${academicPeriod}` : `Ano letivo ${academicPeriod}`)
        : null;

    // Economic line and discount calculations
    const posLabel = (selectedLocker.position || '').toUpperCase();
    const isLowPosition = posLabel.includes('BAIXO') || selectedLocker.id_posicao === 4;
    const discountPercent = selectedLocker.discountPercent !== undefined
        ? Number(selectedLocker.discountPercent)
        : (isLowPosition ? Number(systemConfig?.pc_desconto_posicao_baixa ?? 25) : 0);
    const isEconomic = Boolean((selectedLocker.isEconomic || isLowPosition) && discountPercent > 0);

    const isLarge = (selectedLocker.size || '').toLowerCase() === 'grande';

    const rawOriginalPrice = (function() {
        if (selectedLocker.originalPrice !== undefined && selectedLocker.originalPrice > price) {
            return selectedLocker.originalPrice;
        }
        if (isMonthly) {
            if (selectedLocker.origMonth) return selectedLocker.origMonth;
            if (systemConfig) return isLarge ? (systemConfig.vl_grande_mensal ?? 35) : (systemConfig.vl_pequeno_mensal ?? 25);
        } else if (isQuarterly) {
            if (selectedLocker.origQuarter) return selectedLocker.origQuarter;
            if (systemConfig) return isLarge ? (systemConfig.vl_grande_trimestral ?? 65) : (systemConfig.vl_pequeno_trimestral ?? 45);
        } else if (isAnnual) {
            if (selectedLocker.origAnn) return selectedLocker.origAnn;
            if (systemConfig) return isLarge ? (systemConfig.vl_grande_anual ?? 150) : (systemConfig.vl_pequeno_anual ?? 100);
        } else {
            if (selectedLocker.origSem) return selectedLocker.origSem;
            if (systemConfig) return isLarge ? (systemConfig.vl_grande_semestral ?? 100) : (systemConfig.vl_pequeno_semestral ?? 70);
        }
        // Fallback calculation based on discountPercent if price is known
        if (price && discountPercent > 0 && isEconomic && discountPercent < 100) {
            return Math.round(price / (1 - discountPercent / 100));
        }
        return price;
    })();

    const hasDiscount = Boolean(isEconomic && (rawOriginalPrice > price || discountPercent > 0));
    const discountAmount = hasDiscount 
        ? (rawOriginalPrice > price ? rawOriginalPrice - price : Math.round(rawOriginalPrice * (discountPercent / 100))) 
        : 0;

    const formatBRL = (val) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);

    const rentalSummary = {
        id: selectedLocker.id,
        floor: selectedLocker.floor || '1º Andar',
        size: selectedLocker.size || 'Grande',
        contractType: getPlanName(),
        price: formatBRL(price),
        originalPriceFormatted: formatBRL(rawOriginalPrice),
        discountAmountFormatted: formatBRL(discountAmount),
        durationLabel,
        periodLabel
    };

    const handleContinue = () => {
        if (accepted) {
            navigate('/dashboard/checkout/payment', { 
                state: { 
                    locker: { 
                        ...selectedLocker, 
                        price: price,
                        isEconomic,
                        discountPercent,
                        originalPrice: rawOriginalPrice,
                        discountAmount
                    } 
                } 
            });
        }
    };

    return (
        <>
            <div className="checkout-review-container">
                {/* Top Navigation Bar: Voltar | Stepper | Checkout Seguro */}
                <header className="checkout-top-nav">
                    <button 
                        type="button" 
                        className="btn-back-checkout" 
                        onClick={() => navigate(-1)}
                        aria-label="Voltar para a etapa anterior"
                    >
                        <ChevronLeft size={18} />
                        <span>Voltar</span>
                    </button>

                    <div className="checkout-stepper" aria-label="Progresso do checkout">
                        <div className="stepper-item completed">
                            <span className="stepper-badge" aria-hidden="true">
                                <Check size={12} strokeWidth={3} />
                            </span>
                            <span className="stepper-label">Armário</span>
                        </div>
                        <div className="stepper-divider completed" aria-hidden="true" />
                        <div className="stepper-item active" aria-current="step">
                            <span className="stepper-badge" aria-hidden="true">2</span>
                            <span className="stepper-label">Revisão</span>
                        </div>
                        <div className="stepper-divider" aria-hidden="true" />
                        <div className="stepper-item pending">
                            <span className="stepper-badge" aria-hidden="true">3</span>
                            <span className="stepper-label">Pagamento</span>
                        </div>
                    </div>

                    <div className="top-nav-spacer" aria-hidden="true" />
                </header>

                {/* Page Heading */}
                <div className="checkout-heading">
                    <h1>Revise sua locação</h1>
                    <p>Confira os dados e aceite os termos para continuar.</p>
                </div>

                {/* Main Content Grid */}
                <main className="checkout-content-grid">
                    {/* Top Row: 2 Columns on Desktop */}
                    <div className="checkout-cards-row">
                        {/* Card 1: Sua reserva (Compact & Clean) */}
                        <section className="checkout-card reserve-summary-card">
                            <div className="card-top-title">
                                <h2>Sua reserva</h2>
                            </div>

                            <div className="reserve-details-row">
                                <div className="locker-picto-box" aria-hidden="true">
                                    <div className="nav-mask-icon icon-lockers" />
                                </div>
                                <div className="reserve-details-info">
                                    <h3>Armário #{rentalSummary.id}</h3>
                                    <div className="reserve-meta-item">
                                        <Layers size={13} className="meta-icon" />
                                        <span>{rentalSummary.size} · {rentalSummary.floor}</span>
                                    </div>
                                    <div className="reserve-meta-item duration-meta">
                                        <Calendar size={13} className="meta-icon duration-icon" />
                                        <div className="duration-lines">
                                            <span className="duration-main">{rentalSummary.durationLabel}</span>
                                            {rentalSummary.periodLabel && (
                                                <span className="duration-period">{rentalSummary.periodLabel}</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {hasDiscount ? (
                                <div className="reserve-pricing-section">
                                    <div className="reserve-divider" />
                                    <div className="reserve-pricing-rows">
                                        <div className="pricing-row original-price-row">
                                            <span className="pricing-row-label">Valor original</span>
                                            <span className="pricing-row-value original-strikethrough">{rentalSummary.originalPriceFormatted}</span>
                                        </div>
                                        <div className="pricing-row discount-price-row">
                                            <div className="discount-label-col">
                                                <span className="discount-title">
                                                    <span className="discount-prefix">Desconto </span>Linha Econômica
                                                </span>
                                                <span className="discount-percent-badge">-{discountPercent}%</span>
                                            </div>
                                            <span className="pricing-row-value discount-amount-value">- {rentalSummary.discountAmountFormatted}</span>
                                        </div>
                                    </div>
                                    <div className="reserve-sub-divider" />
                                    <div className="reserve-total-footer">
                                        <span className="total-label">Total da locação</span>
                                        <span className="total-value">{rentalSummary.price}</span>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    <div className="reserve-divider" />
                                    <div className="reserve-total-footer">
                                        <span className="total-label">Total da locação</span>
                                        <span className="total-value">{rentalSummary.price}</span>
                                    </div>
                                </>
                            )}
                        </section>

                        {/* Card 2: Antes de continuar (Desktop-only card; on mobile it is merged below) */}
                        <section className="checkout-card pre-rules-card desktop-only-card">
                            <div className="card-top-title">
                                <h2>Antes de continuar</h2>
                            </div>

                            <ul className="rules-bullet-list">
                                <li className="rule-bullet-item">
                                    <CheckCircle2 size={15} className="rule-check" />
                                    <span>Uso individual e exclusivo do armário</span>
                                </li>
                                <li className="rule-bullet-item">
                                    <CheckCircle2 size={15} className="rule-check" />
                                    <span>É vedado guardar itens ilícitos (drogas, armas, etc.)</span>
                                </li>
                                <li className="rule-bullet-item">
                                    <CheckCircle2 size={15} className="rule-check" />
                                    <span>Responsabilidade pela conservação interna e externa</span>
                                </li>
                                <li className="rule-bullet-item">
                                    <CheckCircle2 size={15} className="rule-check" />
                                    <span>Cadeado de responsabilidade do usuário</span>
                                </li>
                            </ul>

                            <div className="rules-info-footer">
                                <Info size={13} />
                                <span>Resumo informativo. Leia o contrato integral abaixo.</span>
                            </div>
                        </section>
                    </div>

                    {/* Card 2 (on Mobile) / Card 3 (on Desktop): Termos e condições de locação */}
                    <section className="checkout-card terms-overview-card">
                        <div className="terms-card-header">
                            <div className="terms-header-left">
                                <FileText size={17} className="card-title-icon" />
                                <h2>Termos e condições de locação</h2>
                            </div>
                            <span className="contract-badge-pill">Contrato</span>
                        </div>

                        <div className="terms-card-content">
                            <div className="terms-intro-box">
                                <p className="terms-summary-text">
                                    Ao alugar um armário, você concorda com as regras de uso, conservação, segurança e responsabilidades descritas no contrato.
                                </p>
                            </div>

                            {/* Mobile-integrated rules (visible only on mobile) */}
                            <ul className="rules-bullet-list mobile-only-rules">
                                <li className="rule-bullet-item">
                                    <CheckCircle2 size={15} className="rule-check" />
                                    <span>Uso individual e exclusivo</span>
                                </li>
                                <li className="rule-bullet-item">
                                    <CheckCircle2 size={15} className="rule-check" />
                                    <span>É vedado guardar itens ilícitos</span>
                                </li>
                                <li className="rule-bullet-item">
                                    <CheckCircle2 size={15} className="rule-check" />
                                    <span>Responsabilidade pela conservação do armário</span>
                                </li>
                            </ul>

                            <button
                                type="button"
                                className="btn-view-full-terms"
                                onClick={() => setIsTermsModalOpen(true)}
                                aria-haspopup="dialog"
                            >
                                <FileText size={15} />
                                <span>Visualizar termos</span>
                                <ExternalLink size={13} />
                            </button>
                        </div>
                    </section>
                </main>

                {/* Acceptance and Action Area */}
                <footer className="checkout-action-footer">
                    <label className="terms-checkbox-label">
                        <input
                            type="checkbox"
                            id="accept-terms-checkbox"
                            checked={accepted}
                            onChange={(e) => setAccepted(e.target.checked)}
                            className="sr-only"
                        />
                        <div className={`custom-checkbox-box ${accepted ? 'checked' : ''}`} aria-hidden="true">
                            <svg className="animated-check-svg" viewBox="0 0 24 24" fill="none">
                                <path
                                    d="M5 12.5L9.5 17L19 7.5"
                                    stroke="currentColor"
                                    strokeWidth="2.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    pathLength="1"
                                />
                            </svg>
                        </div>
                        <span className="terms-label-text">
                            Li e concordo com os termos e condições da locação.
                        </span>
                    </label>

                    <button
                        type="button"
                        className={`btn-continue-checkout ${!accepted ? 'disabled' : ''}`}
                        disabled={!accepted}
                        onClick={handleContinue}
                    >
                        <span>Continuar para pagamento</span>
                        <ArrowRight size={17} />
                    </button>
                </footer>
            </div>

            {/* Accessible Full Terms Modal / Mobile Full-Screen Takeover */}
            {isTermsModalOpen && (
                <div
                    className="terms-modal-overlay"
                    onClick={() => setIsTermsModalOpen(false)}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="terms-modal-title"
                >
                    <div
                        className="terms-modal-card"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <header className="terms-modal-header">
                            <div className="terms-modal-title-wrapper">
                                <FileText size={19} className="modal-title-icon" />
                                <h2 id="terms-modal-title">Termos e Condições de Locação</h2>
                            </div>
                            <button
                                type="button"
                                className="terms-modal-close-btn"
                                onClick={() => setIsTermsModalOpen(false)}
                                aria-label="Fechar termos de locação"
                            >
                                <X size={20} />
                            </button>
                        </header>

                        <div className="terms-modal-body custom-scrollbar">
                            {isLoading ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '8px 0' }} aria-busy="true" aria-label="Carregando regulamento">
                                    <div className="skeleton-shimmer skeleton-line" style={{ width: '45%', height: '18px', marginBottom: '6px' }} />
                                    <div className="skeleton-shimmer skeleton-line" style={{ width: '100%' }} />
                                    <div className="skeleton-shimmer skeleton-line" style={{ width: '94%' }} />
                                    <div className="skeleton-shimmer skeleton-line" style={{ width: '98%' }} />
                                    <div className="skeleton-shimmer skeleton-line" style={{ width: '82%' }} />
                                    <div className="skeleton-shimmer skeleton-line" style={{ width: '96%', marginTop: '8px' }} />
                                    <div className="skeleton-shimmer skeleton-line" style={{ width: '74%' }} />
                                </div>
                            ) : (
                                <div
                                    className="terms-legal-text"
                                    dangerouslySetInnerHTML={{
                                        __html: contractText
                                            .replace(/\n\n/g, '<br/><br/>')
                                            .replace(/\n/g, '<br/>')
                                    }}
                                />
                            )}
                        </div>

                        <footer className="terms-modal-footer">
                            <button
                                type="button"
                                className="btn-modal-dismiss"
                                onClick={() => setIsTermsModalOpen(false)}
                            >
                                Entendi e fechar
                            </button>
                        </footer>
                    </div>
                </div>
            )}
        </>
    );
};

export default DigitalContract;
