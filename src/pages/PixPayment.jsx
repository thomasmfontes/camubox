import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
    QrCode,
    Copy,
    RefreshCcw,
    Check,
    CheckCircle2,
    Clock,
    XCircle,
    ChevronLeft,
    ArrowRight,
    Shield,
    CreditCard,
    ChevronRight,
    AlertCircle,
    Barcode,
    HandCoins,
    Tag,
    X,
    Layers,
    Calendar
} from 'lucide-react';
import { supabase, dbService } from '../services/supabaseClient';
import './PixPayment.css';

const PixPayment = ({ user }) => {
    const navigate = useNavigate();
    const hasGenerated = useRef(false);
    const location = useLocation();
    const { state } = location;
    
    const queryParams = new URLSearchParams(location.search);
    const urlPaymentStatus = queryParams.get('payment_status') || queryParams.get('status');
    const urlCorrelationID = queryParams.get('correlationID') || queryParams.get('external_reference');

    // Status can be: 'selecting' -> 'generating' -> 'pending' -> 'verifying' -> 'confirmed' -> 'error'
    const [status, setStatus] = useState(urlPaymentStatus ? 'verifying' : 'selecting');
    const [paymentMethod, setPaymentMethod] = useState(null); // 'pix', 'card_boleto'
    const [copied, setCopied] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    // Self-healing database lookups when returning from checkout redirect with empty state
    const [isFetchingContext, setIsFetchingContext] = useState(false);

    const [isExchange, setIsExchange] = useState(state?.type === 'exchange');
    const [isUpgrade, setIsUpgrade] = useState(state?.type === 'upgrade');
    const [isRenewal, setIsRenewal] = useState(state?.locker?.isRenewal === true);
    
    const exchangeInfo = state?.exchangeInfo;
    const upgradeInfo = state?.upgradeInfo;
    
    const [selectedLocker, setSelectedLocker] = useState(state?.locker || {
        id: '000',
        size: 'N/A',
        plan: 'semestral',
        priceSem: 0,
        priceAnn: 0
    });

    const planType = (selectedLocker?.plan || '').toLowerCase();
    const isMonthly = planType === 'mensal';
    const isQuarterly = planType === 'trimestral';
    const isSemestral = planType === 'semestral';
    const isAnnual = planType === 'anual';

    const getInitialPrice = () => {
        if (!state) return 0;
        const isEx = state.type === 'exchange';
        const isUp = state.type === 'upgrade';
        if (isUp) return state.upgradeInfo?.fee ?? 50;
        if (isEx) return state.exchangeInfo?.fee ?? 20;
        if (state.locker?.selectedPrice !== undefined) return state.locker.selectedPrice;
        if (state.locker?.price !== undefined) return state.locker.price;
        if (isMonthly) return state.locker?.priceMonth ?? 25;
        if (isQuarterly) return state.locker?.priceQuarter ?? 45;
        if (isAnnual) return state.locker?.priceAnn ?? 100;
        return state.locker?.priceSem ?? 70;
    };

    const initialPriceValue = getInitialPrice();
    const [basePrice, setBasePrice] = useState(initialPriceValue);
    const [price, setPrice] = useState(initialPriceValue);

    // Coupon State
    const [couponCode, setCouponCode] = useState('');
    const [appliedCoupon, setAppliedCoupon] = useState(null); // { coupon, discountAmount, finalPrice, message }
    const [couponError, setCouponError] = useState('');
    const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);

    // Pix Countdown Timer (30 minutes matching backend reservation)
    const [pixTimeLeft, setPixTimeLeft] = useState(30 * 60);

    useEffect(() => {
        if (status !== 'pending' || paymentMethod !== 'pix') return;

        setPixTimeLeft(30 * 60);
        const timer = setInterval(() => {
            setPixTimeLeft(prev => {
                if (prev <= 1) {
                    clearInterval(timer);
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(timer);
    }, [status, paymentMethod]);

    const formatPixTimer = (seconds) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    const handleApplyCoupon = async () => {
        if (!couponCode.trim()) return;
        setCouponError('');
        setIsValidatingCoupon(true);
        try {
            const res = await dbService.coupons.validate(couponCode, basePrice);
            if (!res.valid) {
                setCouponError(res.message);
                setAppliedCoupon(null);
                setPrice(basePrice);
            } else {
                setAppliedCoupon(res);
                setPrice(res.finalPrice);
                setCouponError('');
            }
        } catch (err) {
            setCouponError('Erro ao validar cupom. Tente novamente.');
        } finally {
            setIsValidatingCoupon(false);
        }
    };

    const handleRemoveCoupon = () => {
        setAppliedCoupon(null);
        setCouponCode('');
        setCouponError('');
        setPrice(basePrice);
    };

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentSemester = now.getMonth() < 6 ? 1 : 2;
    const academicPeriod = isSemestral
        ? `${currentYear}.${currentSemester}`
        : currentSemester === 1
            ? `${currentYear}.1 / ${currentYear}.2`
            : `${currentYear}.2 / ${currentYear + 1}.1`;

    const getContractTitle = () => {
        if (isUpgrade) return 'Upgrade para Anual';
        if (isExchange) return 'Taxa de Troca';
        if (isRenewal) return `Renovação ${isMonthly ? 'Mensal' : isQuarterly ? 'Trimestral' : isAnnual ? 'Anual' : 'Semestral'}`;
        if (isMonthly) return 'Mensal';
        if (isQuarterly) return 'Trimestral';
        if (isAnnual) return 'Anual';
        return 'Semestral';
    };

    const durationLabel = selectedLocker?.durationLabel || (
        isMonthly 
            ? '30 dias de locação' 
            : isQuarterly 
                ? '90 dias de locação' 
                : isAnnual 
                    ? '12 meses de locação' 
                    : isExchange 
                        ? 'Troca de armário' 
                        : isUpgrade 
                            ? 'Migração Anual' 
                            : '6 meses de locação'
    );

    const periodLabel = selectedLocker?.periodLabel || (
        (!isExchange && (isSemestral || isAnnual)) 
            ? (isSemestral ? `Semestre ${academicPeriod}` : `Ano letivo ${academicPeriod}`)
            : null
    );

    const formatBRL = (val) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);

    const posLabel = (selectedLocker.position || '').toUpperCase();
    const isLowPosition = posLabel.includes('BAIXO') || selectedLocker.id_posicao === 4;
    const discountPercent = selectedLocker.discountPercent !== undefined
        ? Number(selectedLocker.discountPercent)
        : (isLowPosition ? 25 : 0);
    const isEconomic = Boolean((selectedLocker.isEconomic || isLowPosition) && discountPercent > 0);

    const rawOriginalPrice = (function() {
        if (selectedLocker.originalPrice !== undefined && selectedLocker.originalPrice > basePrice) {
            return selectedLocker.originalPrice;
        }
        if (basePrice && discountPercent > 0 && isEconomic && discountPercent < 100) {
            return Math.round(basePrice / (1 - discountPercent / 100));
        }
        return basePrice;
    })();

    const hasEconomicDiscount = Boolean(isEconomic && (rawOriginalPrice > basePrice || discountPercent > 0));
    const economicDiscountAmount = hasEconomicDiscount ? Math.max(0, rawOriginalPrice - basePrice) : 0;

    const rentalDetails = {
        id: selectedLocker.id,
        contract: getContractTitle(),
        price: formatBRL(price)
    };

    const [qrCodeData, setQrCodeData] = useState(null);
    const [inPersonPayment, setInPersonPayment] = useState(null);

    // Increment coupon usage upon confirmed payment
    useEffect(() => {
        if (status === 'confirmed' && appliedCoupon?.coupon?.id_cupom) {
            dbService.coupons.incrementUsage(appliedCoupon.coupon.id_cupom);
        }
    }, [status, appliedCoupon]);

    // Context Recovery Effect
    useEffect(() => {
        const fetchContextFromCorrelation = async () => {
            // Only fetch if state is missing but we have correlationID in URL
            if (state || !urlCorrelationID) return;
            
            setIsFetchingContext(true);
            try {
                let cleanUrlCorrelationID = urlCorrelationID;
                if (urlCorrelationID.includes('_')) {
                    const parts = urlCorrelationID.split('_');
                    const lastPart = parts[parts.length - 1];
                    if (!isNaN(Number(lastPart)) && lastPart.length >= 10) {
                        cleanUrlCorrelationID = parts.slice(0, -1).join('_');
                    }
                }
                if (cleanUrlCorrelationID.startsWith('REG_')) {
                    cleanUrlCorrelationID = cleanUrlCorrelationID.substring(4);
                }

                if (cleanUrlCorrelationID.startsWith('UPG_')) {
                    const [, rentalId] = cleanUrlCorrelationID.split('_');
                    setIsUpgrade(true);
                    
                    const { data: rental } = await supabase
                         .from('t_locacao')
                         .select('id_armario')
                         .eq('id_locacao', rentalId)
                         .maybeSingle();
                         
                    if (rental) {
                        const { data: locker } = await supabase
                            .from('v_armario')
                            .select('*')
                            .eq('id_armario', rental.id_armario)
                            .maybeSingle();
                            
                        if (locker) {
                            setSelectedLocker({
                                id: String(locker.cd_armario).padStart(3, '0'),
                                size: locker.nm_tamanho,
                                plan: 'Anual',
                                floor: locker.nm_local,
                                dbId: locker.id_armario
                            });
                        }
                    }
                    setPrice(50);
                } else if (cleanUrlCorrelationID.startsWith('EXC_')) {
                    const newLockerId = cleanUrlCorrelationID.split('_')[3];
                    setIsExchange(true);
                    
                    const { data: locker } = await supabase
                        .from('v_armario')
                        .select('*')
                        .eq('id_armario', newLockerId)
                        .maybeSingle();
                        
                    if (locker) {
                        setSelectedLocker({
                            id: String(locker.cd_armario).padStart(3, '0'),
                            size: locker.nm_tamanho,
                            plan: 'Troca',
                            floor: locker.nm_local,
                            dbId: locker.id_armario
                        });
                    }
                    setPrice(20);
                } else {
                    // Regular rental or renewal
                    const rentalId = parseInt(cleanUrlCorrelationID, 10);
                    if (!isNaN(rentalId)) {
                        const { data: rental } = await supabase
                            .from('t_locacao')
                            .select('*')
                            .eq('id_locacao', rentalId)
                            .maybeSingle();
                            
                        if (rental) {
                            const { data: locker } = await supabase
                                .from('v_armario')
                                .select('*')
                                .eq('id_armario', rental.id_armario)
                                .maybeSingle();
                                
                            if (locker) {
                                const isMon = Number(rental.id_tipo) === 3;
                                const isQtr = Number(rental.id_tipo) === 4;
                                const isAnn = Number(rental.id_tipo) === 2;
                                const isSem = Number(rental.id_tipo) === 1;
                                
                                const { data: configData } = await dbService.settings.get();
                                let calculatedPrice = 0;
                                const sizeKey = (locker.nm_tamanho || '').toLowerCase() === 'pequeno' ? 'Pq' : 'Gr';
                                
                                if (configData) {
                                    if (isMon) {
                                        calculatedPrice = sizeKey === 'Pq' ? (configData.vl_pequeno_mensal || 25) : (configData.vl_grande_mensal || 35);
                                    } else if (isQtr) {
                                        calculatedPrice = sizeKey === 'Pq' ? (configData.vl_pequeno_trimestral || 45) : (configData.vl_grande_trimestral || 65);
                                    } else if (isSem) {
                                        calculatedPrice = sizeKey === 'Pq' ? configData.vl_pequeno_semestral : configData.vl_grande_semestral;
                                    } else {
                                        calculatedPrice = sizeKey === 'Pq' ? configData.vl_pequeno_anual : configData.vl_grande_anual;
                                    }

                                    const posLabelUpper = String(locker.nm_posicao || '').toUpperCase();
                                    const isEcon = posLabelUpper.includes('BAIXO');
                                    if (isEcon) {
                                        const pct = Number(configData.pc_desconto_posicao_baixa) || 25;
                                        calculatedPrice = Math.round(Number(calculatedPrice) * (1 - pct / 100));
                                    }
                                }

                                const recoveredBasePrice = calculatedPrice;
                                const appliedDiscount = Number(rental.vl_desconto_aplicado) || 0;
                                const finalRecoveredPrice = Math.max(0, Math.round((recoveredBasePrice - appliedDiscount) * 100) / 100);
                                
                                const isRen = rental.dc_correlation_id?.startsWith('REN_') || false;
                                setIsRenewal(isRen);
                                
                                setSelectedLocker({
                                    id: String(locker.cd_armario).padStart(3, '0'),
                                    size: locker.nm_tamanho,
                                    plan: isMon ? 'mensal' : isQtr ? 'trimestral' : isAnn ? 'anual' : 'semestral',
                                    floor: locker.nm_local,
                                    position: locker.nm_posicao,
                                    dbId: locker.id_armario,
                                    isRenewal: isRen
                                });
                                setBasePrice(recoveredBasePrice);
                                setPrice(finalRecoveredPrice);
                            }
                        }
                    }
                }
            } catch (err) {
                console.error('Error fetching correlation context:', err);
            } finally {
                setIsFetchingContext(false);
            }
        };

        fetchContextFromCorrelation();
    }, [urlCorrelationID, state]);

    // Handle return status from Mercado Pago checkout redirect
    useEffect(() => {
        if (urlPaymentStatus) {
            const statusLower = urlPaymentStatus.toLowerCase();
            if (statusLower === 'success' || statusLower === 'approved') {
                setStatus('confirmed');
            } else if (statusLower === 'pending' || statusLower === 'in_process') {
                setStatus('pending');
            } else {
                // If payment failed, aborted, or cancelled, return to payment selection page
                setStatus('selecting');
                setErrorMsg('O pagamento anterior não foi concluído. Selecione uma das opções abaixo para tentar novamente.');
            }
        }
    }, [urlPaymentStatus]);

    const getOrCreateRentalCorrelationID = async (selectedPaymentMethod) => {
        let correlationID;

        if (!correlationID) {
            if (isUpgrade) {
                correlationID = `UPG_${upgradeInfo.rentalId}_${upgradeInfo.newTypeId}`;
            } else if (isExchange) {
                correlationID = `EXC_${exchangeInfo.rentalId}_${exchangeInfo.oldLockerId}_${selectedLocker.dbId}`;
            } else {
                const { data: sessionData } = await supabase.auth.getSession();
                const accessToken = sessionData?.session?.access_token;
                if (!accessToken) {
                    throw new Error('Sua sessão expirou. Entre novamente para continuar.');
                }

                const response = await fetch('/api/payment/reserve', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${accessToken}`
                    },
                    body: JSON.stringify({
                        lockerId: selectedLocker.dbId,
                        typeId: isMonthly ? 3 : isQuarterly ? 4 : isAnnual ? 2 : 1,
                        previousRentalId: isRenewal ? selectedLocker.previousContractId : null,
                        paymentMethod: selectedPaymentMethod,
                        couponId: appliedCoupon?.coupon?.id_cupom || null,
                        discountAmount: appliedCoupon?.discountAmount || 0
                    })
                });

                if (!response.ok) {
                    let errMsg = 'Não foi possível reservar este armário.';
                    try {
                        const errJson = await response.json();
                        errMsg = errJson.error || errJson.message || errMsg;
                    } catch {
                        const text = await response.text();
                        errMsg = text ? `Erro ${response.status}: ${text.substring(0, 80)}` : `Erro ${response.status}`;
                    }
                    throw new Error(errMsg);
                }

                const result = await response.json();

                correlationID = String(result.reservation.id_locacao);
            }
        }

        return correlationID;
    };

    const handleSelectMethod = (method) => {
        setErrorMsg(''); // Clear any previous error banner
        if (price <= 0) {
            setErrorMsg('O total a pagar é R$ 0,00. Gateways de pagamento não aceitam cobranças com valor zero.');
            return;
        }
        setPaymentMethod(method);
        if (method === 'credit_card' || method === 'boleto') {
            setStatus('redirecting');
            generatePreference(method);
        } else if (method === 'in_person') {
            setStatus('generating');
            requestInPersonPayment();
        } else {
            setStatus('generating');
        }
    };

    const requestInPersonPayment = async () => {
        try {
            const correlationID = await getOrCreateRentalCorrelationID('in_person');
            const { data: sessionData } = await supabase.auth.getSession();
            const accessToken = sessionData?.session?.access_token;
            if (!accessToken) throw new Error('Sua sessão expirou. Entre novamente para continuar.');

            const response = await fetch('/api/payment/in-person', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${accessToken}`
                },
                body: JSON.stringify({
                    correlationID,
                    operation: isRenewal ? 'renewal' : isExchange ? 'exchange' : isUpgrade ? 'upgrade' : 'rental',
                    previousRentalId: isRenewal ? selectedLocker.previousContractId : null
                })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Não foi possível solicitar o pagamento presencial.');

            setInPersonPayment(result.payment);
            setStatus('in_person_pending');
        } catch (error) {
            console.error('[In-person payment request]', error);
            setErrorMsg(error.message || 'Não foi possível solicitar o pagamento presencial.');
            setPaymentMethod(null);
            setStatus('selecting');
        }
    };

    const generatePreference = async (selectedMethod) => {
        try {
            const correlationID = await getOrCreateRentalCorrelationID(selectedMethod);
            if (!correlationID) return;

            // Reuse the checkout for the same order. Creating several nearly identical
            // preferences in sequence can look like duplicate payment attempts to antifraud.
            const preferenceCacheKey = `camubox_mp_preference_${correlationID}_${selectedMethod}`;
            const cachedPreference = JSON.parse(sessionStorage.getItem(preferenceCacheKey) || 'null');
            const cacheLifetimeMs = 30 * 60 * 1000;
            if (cachedPreference?.initPoint && Date.now() - cachedPreference.createdAt < cacheLifetimeMs) {
                window.location.href = cachedPreference.initPoint;
                return;
            }

            const { data: sessionData } = await supabase.auth.getSession();
            const accessToken = sessionData?.session?.access_token;
            if (!accessToken) {
                throw new Error('Sua sessão expirou. Entre novamente para continuar.');
            }

            const isPrefixed = correlationID.startsWith('EXC_') || correlationID.startsWith('UPG_') || correlationID.startsWith('REN_');
            const uniqueCorrelationID = isPrefixed ? `${correlationID}_${Date.now()}` : `REG_${correlationID}_${Date.now()}`;

            const response = await fetch('/api/payment/preference', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${accessToken}`
                },
                body: JSON.stringify({
                    correlationID: uniqueCorrelationID,
                    value: price * 100, // em centavos
                    comment: `CAMUBOX: ${isUpgrade ? 'Upgrade' : isExchange ? 'Troca' : isRenewal ? 'Renovação' : 'Locação'} Armário ${selectedLocker.id} (${user.name || user.email})`,
                    customer: {
                        name: user.nm_usuario || user.name || user.email,
                        email: user.email,
                        phone: user.nr_celular || user.phone || ''
                    },
                    paymentMethod: selectedMethod,
                    origin: window.location.origin
                })
            });

            if (!response.ok) {
                const text = await response.text();
                throw new Error(`Erro ${response.status}: ${text.substring(0, 50)}...`);
            }

            const data = await response.json();
            sessionStorage.setItem(preferenceCacheKey, JSON.stringify({
                initPoint: data.initPoint,
                createdAt: Date.now()
            }));
            // Redirect to Mercado Pago checkout
            window.location.href = data.initPoint;
        } catch (err) {
            console.error('Erro ao gerar preferência Mercado Pago:', err);
            setErrorMsg(err.message || 'Erro ao redirecionar para o Mercado Pago. Tente novamente.');
            setStatus('selecting'); // Fallback to selecting state so they can try another method
        }
    };

    // Gerar cobrança real na Mercado Pago (Pix)
    useEffect(() => {
        let subscription;
        let checkInterval;

        const generatePix = async () => {
            if (!user || paymentMethod !== 'pix' || hasGenerated.current) return;
            hasGenerated.current = true;
            
            try {
                const correlationID = await getOrCreateRentalCorrelationID(paymentMethod);
                if (!correlationID) return;

                const { data: sessionData } = await supabase.auth.getSession();
                const accessToken = sessionData?.session?.access_token;
                if (!accessToken) {
                    throw new Error('Sua sessão expirou. Entre novamente para continuar.');
                }

                const isPrefixed = correlationID.startsWith('EXC_') || correlationID.startsWith('UPG_') || correlationID.startsWith('REN_');
                const uniqueCorrelationID = isPrefixed ? `${correlationID}_${Date.now()}` : `REG_${correlationID}_${Date.now()}`;

                // Chamar nossa API de backend para criar a cobrança Pix no Mercado Pago
                const response = await fetch('/api/payment/charge', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${accessToken}`
                    },
                    body: JSON.stringify({
                        correlationID: uniqueCorrelationID,
                        value: price * 100,
                        comment: `CAMUBOX: ${isUpgrade ? 'Upgrade' : isExchange ? 'Troca' : isRenewal ? 'Renovação' : 'Locação'} Armário ${selectedLocker.id} (${user.name || user.email})`,
                        customer: {
                            name: user.nm_usuario || user.name || user.email,
                            email: user.email,
                            phone: user.nr_celular || user.phone || '',
                        }
                    })
                });

                if (!response.ok) {
                    const text = await response.text();
                    throw new Error(`Erro ${response.status}: ${text.substring(0, 50)}...`);
                }

                const data = await response.json();
                setQrCodeData(data.charge);
                setStatus('pending');

                // Escutar mudanças via Realtime (Canal Único)
                const watchId = (isExchange || isUpgrade) ? (isExchange ? exchangeInfo.rentalId.toString() : upgradeInfo.rentalId.toString()) : correlationID;
                subscription = supabase
                    .channel(`status-${watchId}`)
                    .on('postgres_changes', { 
                        event: 'UPDATE', 
                        schema: 'public', 
                        table: 't_locacao',
                        filter: `id_locacao=eq.${watchId}`
                    }, (payload) => {
                        console.log('🔔 Realtime Update:', payload);
                        if (isUpgrade) {
                            if (payload.new.id_tipo === 2) {
                                setStatus('confirmed');
                            }
                        } else if (isExchange) {
                            if (payload.new.id_armario === selectedLocker.dbId) {
                                setStatus('confirmed');
                                dbService.waitingList.complete(selectedLocker.dbId, user.id_usuario);
                            }
                        } else {
                            if (payload.new.id_status === 1) {
                                setStatus('confirmed');
                                dbService.waitingList.complete(selectedLocker.dbId, user.id_usuario);
                            }
                        }
                    })
                    .subscribe();

                // Fallback: Verificação Manual a cada 5 segundos
                checkInterval = setInterval(async () => {
                    if (isUpgrade) {
                        const { data: currentRental } = await supabase
                            .from('t_locacao')
                            .select('id_tipo')
                            .eq('id_locacao', upgradeInfo.rentalId)
                            .single();
                        
                        if (currentRental?.id_tipo === 2) {
                            setStatus('confirmed');
                            clearInterval(checkInterval);
                        }
                    } else if (isExchange) {
                        const { data: currentRental } = await supabase
                            .from('t_locacao')
                            .select('id_armario')
                            .eq('id_locacao', exchangeInfo.rentalId)
                            .single();
                        
                        if (currentRental?.id_armario === selectedLocker.dbId) {
                            setStatus('confirmed');
                            clearInterval(checkInterval);
                        }
                    } else {
                        const { data: currentRental } = await supabase
                            .from('t_locacao')
                            .select('id_status')
                            .eq('id_locacao', correlationID)
                            .single();
                        
                        if (currentRental?.id_status === 1) {
                            setStatus('confirmed');
                            clearInterval(checkInterval);
                        }
                    }
                }, 5000);

            } catch (err) {
                console.error('Erro Mercado Pago:', err);
                setErrorMsg(err.message || 'Erro ao gerar PIX. Verifique sua conexão ou tente mais tarde.');
                setStatus('error');
            }
        };

        generatePix();

        return () => {
            if (subscription) supabase.removeChannel(subscription);
            if (checkInterval) clearInterval(checkInterval);
        };
    }, [user, paymentMethod, exchangeInfo?.rentalId, exchangeInfo?.oldLockerId, isExchange, isSemestral, price, selectedLocker.dbId, selectedLocker.id, navigate]);

    const handleCopy = () => {
        if (qrCodeData?.brCode) {
            navigator.clipboard.writeText(qrCodeData.brCode);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    const releasePendingReservation = async () => {
        if (isExchange || isUpgrade || !selectedLocker?.dbId) return;
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const accessToken = sessionData?.session?.access_token;
            if (!accessToken) return;

            await fetch('/api/payment/reserve', {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${accessToken}`
                },
                body: JSON.stringify({ lockerId: selectedLocker.dbId })
            });
        } catch (err) {
            console.warn('[Reserve Release]', err);
        }
    };

    const handleBack = async () => {
        if (status === 'pending' || status === 'generating' || status === 'error' || status === 'in_person_pending') {
            hasGenerated.current = false;
            setPaymentMethod(null);
            setStatus('selecting');
            setErrorMsg('');
        } else {
            await releasePendingReservation();
            if (urlCorrelationID || urlPaymentStatus) {
                navigate('/dashboard/lockers');
            } else {
                navigate(-1);
            }
        }
    };

    if (isFetchingContext) {
        return (
            <div className="checkout-review-container checkout-payment-container">
                <main className="checkout-content-grid single-card-center">
                    <section className="checkout-card loading-context-card">
                        <div className="redirect-loader-container">
                            <div className="dual-loader-ring">
                                <div className="ring-spinner-outer"></div>
                                <div className="ring-spinner-inner"></div>
                            </div>
                            <h2>Carregando dados da locação</h2>
                            <p>Recuperando informações do armário e plano contratado no banco de dados...</p>
                        </div>
                    </section>
                </main>
            </div>
        );
    }

    if (status === 'redirecting') {
        const methodLabel = paymentMethod === 'credit_card' ? 'Cartão de Crédito' : (paymentMethod === 'boleto' ? 'Boleto Bancário' : 'Cartão ou Boleto');
        return (
            <div className="checkout-review-container checkout-payment-container">
                <main className="checkout-content-grid single-card-center">
                    <section className="checkout-card redirecting-card animate-pop-in">
                        <div className="redirect-loader-container">
                            <div className="dual-loader-ring">
                                <div className="ring-spinner-outer"></div>
                                <div className="ring-spinner-inner"></div>
                                <Shield size={32} className="center-shield-icon" />
                            </div>
                            <h2>Redirecionamento Seguro</h2>
                            <p>Conectando ao Mercado Pago para processar o seu pagamento via {methodLabel}...</p>
                            <div className="mp-badge-footer">
                                <span>Mercado Pago</span>
                            </div>
                        </div>
                    </section>
                </main>
            </div>
        );
    }

    return (
        <div className="checkout-review-container checkout-payment-container">
            {/* Top Navigation Bar: Voltar | Stepper */}
            <header className="checkout-top-nav">
                <button 
                    type="button" 
                    className="btn-back-checkout" 
                    onClick={handleBack}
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
                    <div className="stepper-item completed">
                        <span className="stepper-badge" aria-hidden="true">
                            <Check size={12} strokeWidth={3} />
                        </span>
                        <span className="stepper-label">Revisão</span>
                    </div>
                    <div className="stepper-divider completed" aria-hidden="true" />
                    <div className="stepper-item active" aria-current="step">
                        <span className="stepper-badge" aria-hidden="true">3</span>
                        <span className="stepper-label">Pagamento</span>
                    </div>
                </div>

                <div className="top-nav-spacer" aria-hidden="true" />
            </header>

            {/* Page Heading */}
            <div className="checkout-heading">
                <h1>{isUpgrade ? 'Upgrade de plano' : isExchange ? 'Taxa de troca' : isRenewal ? 'Renovação de contrato' : 'Finalizar pagamento'}</h1>
                <p>{isUpgrade ? 'Migre para o plano anual e garanta seu armário por mais tempo.' : isExchange ? 'Após o pagamento, sua troca será processada instantaneamente.' : isRenewal ? 'Renove seu armário com prioridade.' : 'Escolha a forma de pagamento para concluir sua locação.'}</p>
            </div>

            {/* Main Content Grid (2 Columns on Desktop) */}
            <main className="checkout-payment-grid">
                {/* Left Column: Action / Payment Method */}
                <div className="checkout-payment-main">
                    <section className="checkout-card payment-action-card">
                        {status !== 'selecting' && (
                            <div className="card-top-header">
                                <h2>{status === 'confirmed' ? 'Confirmação' : status === 'in_person_pending' ? 'Pagamento Presencial' : 'Pagamento via Pix'}</h2>
                                <div className={`status-pill ${status}`}>
                                    {status === 'generating' && <><RefreshCcw size={13} className="animate-spin" /> <span>Gerando...</span></>}
                                    {status === 'pending' && <><Clock size={13} /> <span>Aguardando</span></>}
                                    {status === 'in_person_pending' && <><Clock size={13} /> <span>Aguardando equipe</span></>}
                                    {status === 'verifying' && <><RefreshCcw size={13} className="animate-spin" /> <span>Verificando...</span></>}
                                    {status === 'confirmed' && <><CheckCircle2 size={13} /> <span>Confirmado</span></>}
                                    {status === 'error' && <><XCircle size={13} /> <span>Erro</span></>}
                                </div>
                            </div>
                        )}

                        {status === 'selecting' ? (
                            <div className="payment-method-selector">
                                <div className="card-top-title">
                                    <h2>Forma de pagamento</h2>
                                </div>

                                {errorMsg && (
                                    <div className="payment-error-banner">
                                        <AlertCircle size={16} />
                                        <span>{errorMsg}</span>
                                    </div>
                                )}

                                {/* Coupon Section */}
                                {!isExchange && !isUpgrade && (
                                    <div className="checkout-coupon-box">
                                        {appliedCoupon ? (
                                            <div className="coupon-applied-bar">
                                                <div className="coupon-applied-main">
                                                    <div className="coupon-applied-icon">
                                                        <CheckCircle2 size={16} />
                                                    </div>
                                                    <span className="coupon-applied-code">
                                                        {appliedCoupon.coupon?.cd_codigo || couponCode}
                                                    </span>
                                                    <span className="coupon-applied-badge">
                                                        -R$ {appliedCoupon.discountAmount?.toFixed(2).replace('.', ',')}
                                                    </span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={handleRemoveCoupon}
                                                    className="coupon-remove-btn"
                                                    title="Remover cupom"
                                                    aria-label="Remover cupom"
                                                >
                                                    <X size={15} />
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="coupon-direct-form">
                                                <div className="coupon-direct-row">
                                                    <div className="coupon-input-wrapper">
                                                        <Tag size={16} className="coupon-field-icon" />
                                                        <input
                                                            type="text"
                                                            placeholder="Código do cupom"
                                                            value={couponCode}
                                                            onChange={e => {
                                                                setCouponCode(e.target.value.toUpperCase());
                                                                if (couponError) setCouponError('');
                                                            }}
                                                            onKeyDown={e => e.key === 'Enter' && handleApplyCoupon()}
                                                            className={`coupon-direct-input ${couponError ? 'has-error' : ''}`}
                                                            autoCapitalize="characters"
                                                            autoCorrect="off"
                                                            spellCheck="false"
                                                        />
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={handleApplyCoupon}
                                                        disabled={isValidatingCoupon || !couponCode.trim()}
                                                        className="coupon-direct-btn"
                                                    >
                                                        {isValidatingCoupon ? (
                                                            <RefreshCcw size={14} className="spin-fast" />
                                                        ) : (
                                                            'Aplicar'
                                                        )}
                                                    </button>
                                                </div>
                                                {couponError && (
                                                    <div className="coupon-inline-error">
                                                        <AlertCircle size={13} />
                                                        <span>{couponError}</span>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div className="method-cards-grid">
                                    <button type="button" className="method-card-btn" onClick={() => handleSelectMethod('pix')}>
                                        <div className="method-card-icon pix-icon-bg">
                                            <QrCode size={22} />
                                        </div>
                                        <div className="method-card-info">
                                            <h4>Pix (Imediato)</h4>
                                            <p>Liberação instantânea do armário</p>
                                        </div>
                                        <ChevronRight size={18} className="arrow-icon" />
                                    </button>

                                    <button type="button" className="method-card-btn" onClick={() => handleSelectMethod('credit_card')}>
                                        <div className="method-card-icon card-icon-bg">
                                            <CreditCard size={22} />
                                        </div>
                                        <div className="method-card-info">
                                            <h4>Cartão de Crédito</h4>
                                            <p>Pague em até 12x (liberação rápida)</p>
                                        </div>
                                        <ChevronRight size={18} className="arrow-icon" />
                                    </button>

                                    <button type="button" className="method-card-btn" onClick={() => handleSelectMethod('boleto')}>
                                        <div className="method-card-icon boleto-icon-bg">
                                            <Barcode size={22} />
                                        </div>
                                        <div className="method-card-info">
                                            <h4>Boleto Bancário</h4>
                                            <p>Liberação em até 3 dias úteis</p>
                                        </div>
                                        <ChevronRight size={18} className="arrow-icon" />
                                    </button>

                                    <button type="button" className="method-card-btn" onClick={() => handleSelectMethod('in_person')}>
                                        <div className="method-card-icon in-person-icon-bg">
                                            <HandCoins size={22} />
                                        </div>
                                        <div className="method-card-info">
                                            <h4>Pagamento Presencial</h4>
                                            <p>Pague com a equipe CAMUBOX em até 3 dias</p>
                                        </div>
                                        <ChevronRight size={18} className="arrow-icon" />
                                    </button>
                                </div>

                                <div className="bank-security-notice">
                                    <Shield size={14} />
                                    <span>Pagamentos online liberam o armário após aprovação. No presencial, a liberação ocorre após confirmação da equipe.</span>
                                </div>
                            </div>
                        ) : status === 'in_person_pending' ? (
                            <div className="in-person-pending-card">
                                <div className="in-person-pending-icon"><HandCoins size={36} /></div>
                                <h3>Solicitação registrada</h3>
                                <p>Procure a equipe CAMUBOX para realizar o pagamento. O armário será liberado logo após a confirmação do recebimento.</p>
                                <div className="in-person-reference">
                                    <span>Referência</span>
                                    <strong>{inPersonPayment?.id_woovi_charge || 'Pagamento presencial'}</strong>
                                </div>
                                <button 
                                    type="button" 
                                    className="btn-in-person-done" 
                                    onClick={() => navigate('/dashboard/lockers')}
                                >
                                    Voltar aos armários
                                </button>
                            </div>
                        ) : status === 'confirmed' ? (
                            <div className="payment-success-card animate-bounce-in">
                                <div className="success-header">
                                    <div className="success-icon-wrapper">
                                        <CheckCircle2 size={36} />
                                    </div>
                                    <h3>{isUpgrade ? 'Upgrade Realizado!' : isExchange ? 'Troca Realizada!' : 'Pagamento confirmado!'}</h3>
                                </div>
                                <p>{isUpgrade ? 'Seu plano foi alterado para Anual e a validade do seu contrato foi estendida.' : isExchange ? 'Sua troca foi concluída e o novo armário já está ativo.' : isRenewal ? 'Seu contrato foi renovado! O armário continua garantido para você.' : 'Sua locação foi confirmada e o armário já está liberado.'}</p>
                                <button className="go-to-lockers-btn" onClick={() => navigate('/dashboard/my-locker')}>
                                    <span>Ver Meus Armários</span>
                                    <ArrowRight size={18} />
                                </button>
                            </div>
                        ) : (
                            <div className="qr-main-container">
                                <div className={`qr-frame ${status === 'confirmed' ? 'paid' : ''}`}>
                                    {status === 'generating' ? (
                                        <div className="qr-loader-container">
                                            <RefreshCcw size={42} className="animate-spin" style={{ color: 'var(--primary)', opacity: 0.6 }} />
                                            <span style={{ marginTop: 12, fontSize: '0.82rem', opacity: 0.7 }}>Preparando pagamento Pix...</span>
                                        </div>
                                    ) : status === 'error' ? (
                                        <XCircle size={70} color="#ef4444" />
                                    ) : (
                                        <img src={qrCodeData?.qrCodeImage} alt="QR Code Pix" className="qr-image" />
                                    )}
                                </div>

                                {paymentMethod === 'pix' && status !== 'generating' && (
                                    <>
                                        <p className="qr-instruction">Aponte a câmera do aplicativo do seu banco para o QR Code acima</p>

                                        <div className="pix-copy-area">
                                            <label>Código Copia e Cola</label>
                                            <div className="copy-input-group">
                                                <input type="text" value={qrCodeData?.brCode || 'Gerando código...'} readOnly />
                                                <button 
                                                    type="button" 
                                                    className={`copy-btn-premium ${copied ? 'success' : ''}`} 
                                                    onClick={handleCopy} 
                                                    disabled={!qrCodeData?.brCode}
                                                >
                                                    {copied ? <CheckCircle2 size={16} /> : <Copy size={16} />}
                                                    <span>{copied ? 'Copiado!' : 'Copiar'}</span>
                                                </button>
                                            </div>
                                            {errorMsg && <p className="error-message" style={{color: '#ef4444', marginTop: 8}}>{errorMsg}</p>}
                                        </div>

                                        <div className={`pix-timer-badge ${pixTimeLeft < 300 ? 'warning' : ''}`}>
                                            <Clock size={14} />
                                            {pixTimeLeft > 0 ? (
                                                <span>Pague em até <strong>{formatPixTimer(pixTimeLeft)}</strong></span>
                                            ) : (
                                                <span>Reserva expirada. Por favor, gere um novo código.</span>
                                            )}
                                        </div>

                                        <button 
                                            type="button" 
                                            className="btn-change-payment-method"
                                            onClick={handleBack}
                                        >
                                            <ChevronLeft size={16} />
                                            <span>Trocar forma de pagamento</span>
                                        </button>
                                    </>
                                )}
                            </div>
                        )}
                    </section>

                    {status !== 'confirmed' && status !== 'in_person_pending' && (
                        <div className="checkout-cancel-wrapper mobile-only">
                            <button 
                                type="button" 
                                className="btn-cancel-checkout" 
                                onClick={() => navigate('/dashboard/lockers')}
                            >
                                <X size={15} />
                                <span>Cancelar locação</span>
                            </button>
                        </div>
                    )}
                </div>

                {/* Right Column: "Sua reserva" (Summary Card - Exact Design of DigitalContract) */}
                <aside className="checkout-payment-sidebar">
                    <section className="checkout-card reserve-summary-card">
                        <div className="card-top-title">
                            <h2>{isExchange ? 'Resumo da troca' : 'Sua reserva'}</h2>
                        </div>

                        <div className="reserve-details-row">
                            <div className="locker-picto-box" aria-hidden="true">
                                <div className="nav-mask-icon icon-lockers" />
                            </div>
                            <div className="reserve-details-info">
                                <h3>{isExchange ? `Novo Armário #${selectedLocker.id}` : `Armário #${selectedLocker.id}`}</h3>
                                <div className="reserve-meta-item">
                                    <Layers size={13} className="meta-icon" />
                                    <span>{selectedLocker.size || 'Pequeno'} · {selectedLocker.floor || '1º Andar'}</span>
                                </div>
                                <div className="reserve-meta-item duration-meta">
                                    <Calendar size={13} className="meta-icon duration-icon" />
                                    <div className="duration-lines">
                                        <span className="duration-main">{durationLabel}</span>
                                        {periodLabel && (
                                            <span className="duration-period">{periodLabel}</span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="reserve-pricing-section">
                            <div className="reserve-divider" />
                            <div className="reserve-pricing-rows">
                                {(hasEconomicDiscount || appliedCoupon) && (
                                    <div className="pricing-row original-price-row">
                                        <span className="pricing-row-label">Valor original</span>
                                        <span className="pricing-row-value original-strikethrough">{formatBRL(rawOriginalPrice)}</span>
                                    </div>
                                )}

                                {hasEconomicDiscount && (
                                    <div className="pricing-row discount-price-row">
                                        <div className="discount-label-col">
                                            <span className="discount-title">
                                                <span className="discount-prefix">Desconto </span>Linha Econômica
                                            </span>
                                            <span className="discount-percent-badge">-{discountPercent}%</span>
                                        </div>
                                        <span className="pricing-row-value discount-amount-value">- {formatBRL(economicDiscountAmount)}</span>
                                    </div>
                                )}

                                {appliedCoupon && (
                                    <div className="pricing-row discount-price-row coupon-discount-row">
                                        <div className="discount-label-col">
                                            <span className="discount-title">Cupom</span>
                                            <span className="discount-percent-badge">
                                                {appliedCoupon.coupon?.cd_codigo || couponCode}
                                            </span>
                                        </div>
                                        <span className="pricing-row-value discount-amount-value">- {formatBRL(appliedCoupon.discountAmount)}</span>
                                    </div>
                                )}
                            </div>

                            {(hasEconomicDiscount || appliedCoupon) && <div className="reserve-sub-divider" />}

                            <div className="reserve-total-footer">
                                <span className="total-label">Total a pagar</span>
                                <span className="total-value">{formatBRL(price)}</span>
                            </div>
                        </div>
                    </section>

                    {status !== 'confirmed' && status !== 'in_person_pending' && (
                        <div className="checkout-cancel-wrapper desktop-only">
                            <button 
                                type="button" 
                                className="btn-cancel-checkout" 
                                onClick={() => navigate('/dashboard/lockers')}
                            >
                                <X size={15} />
                                <span>Cancelar locação</span>
                            </button>
                        </div>
                    )}
                </aside>
            </main>
        </div>
    );
};

export default PixPayment;
