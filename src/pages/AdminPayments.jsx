import { useState, useEffect, useMemo } from 'react';
import { 
    Search, 
    Download, 
    CreditCard, 
    TrendingUp, 
    DollarSign, 
    Filter, 
    Calendar,
    X,
    AlertTriangle, 
    Loader2, 
    CheckCircle2, 
    Clock, 
    ChevronLeft, 
    ChevronRight,
    User as UserIcon,
    HandCoins,
    Phone,
    Mail,
    RotateCcw
} from 'lucide-react';
import { supabase, dbService } from '../services/supabaseClient';
import CustomSelect from '../components/CustomSelect';

import './AdminPayments.css';

const RefundCoinIcon = ({ size = 18, className = '' }) => (
    <span
        role="img"
        aria-label="Estornar"
        className={`refund-custom-icon ${className}`}
        style={{
            display: 'inline-block',
            width: `${size}px`,
            height: `${size}px`,
            backgroundColor: 'currentColor',
            WebkitMaskImage: 'url(/assets/refund-icon.png)',
            WebkitMaskSize: 'contain',
            WebkitMaskRepeat: 'no-repeat',
            WebkitMaskPosition: 'center',
            maskImage: 'url(/assets/refund-icon.png)',
            maskSize: 'contain',
            maskRepeat: 'no-repeat',
            maskPosition: 'center',
            verticalAlign: 'middle',
            flexShrink: 0
        }}
    />
);

const AdminPayments = () => {
    const [transactions, setTransactions] = useState([]);
    const [config, setConfig] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [pendingInPerson, setPendingInPerson] = useState([]);
    const [resolutionModal, setResolutionModal] = useState(null);
    const [isResolving, setIsResolving] = useState(false);
    const [refundModal, setRefundModal] = useState(null);
    const [isRefunding, setIsRefunding] = useState(false);
    const [refundSuccessMsg, setRefundSuccessMsg] = useState('');
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [drawerSearch, setDrawerSearch] = useState('');
    
    // Search and Filters
    const [searchTerm, setSearchTerm] = useState('');
    const [filters, setFilters] = useState({
        transactionType: 'All',
        status: 'All'
    });
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    // Helper to generate dynamic mock charges on the browser-side 
    // when running under local Vite dev server where serverless routes are not executed.
    const generateBrowserMockCharges = async () => {
        try {
            console.log('Generating dynamic browser-side mockup payments...');
            
            const { data: rentals } = await supabase.from('t_locacao').select('*').in('id_status', [1, 2, 4]);
            const { data: lockers } = await supabase.from('v_armario').select('*');
            const { data: users } = await supabase.from('t_usuario').select('id_usuario, nm_usuario, dc_email, nr_celular');

            const mockCharges = (rentals || []).map((rental) => {
                const user = (users || []).find(u => u.id_usuario === rental.id_usuario);
                const locker = (lockers || []).find(l => l.id_armario === rental.id_armario);
                
                let val = 70;
                const isPequeno = (locker?.nm_tamanho || 'Pequeno').toLowerCase() === 'pequeno';
                const isSemestral = Number(rental.id_tipo) === 1;
                
                if (isPequeno) {
                    val = isSemestral ? 70 : 100;
                } else {
                    val = isSemestral ? 100 : 150;
                }

                const paidDate = new Date(rental.dt_inicio);
                paidDate.setHours(14, 30, 0);

                const lockerCode = locker ? String(locker.cd_armario).padStart(3, '0') : '053';
                const studentName = user?.nm_usuario || 'Giovanna Rocha';

                return {
                    correlationID: String(rental.id_locacao),
                    value: val * 100, // cents
                    status: 'COMPLETED',
                    customer: {
                        name: studentName,
                        email: user?.dc_email || 'ge.rocha2312@gmail.com',
                        phone: user?.nr_celular || ''
                    },
                    comment: `CAMUBOX: Locação Armário ${lockerCode} (${studentName})`,
                    createdAt: paidDate.toISOString(),
                    paymentDate: paidDate.toISOString(),
                };
            });

            // Append mock locker exchange payments
            if (rentals && rentals.length > 0) {
                const exchangeRental = rentals[0];
                const user = (users || []).find(u => u.id_usuario === exchangeRental.id_usuario);
                const paidDate = new Date(exchangeRental.dt_inicio);
                paidDate.setDate(paidDate.getDate() + 1);
                
                const studentName = user?.nm_usuario || 'Pedro Souza';

                mockCharges.push({
                    correlationID: `EXC_${exchangeRental.id_locacao}_9_10`,
                    value: 2000, // R$ 20.00
                    status: 'COMPLETED',
                    customer: {
                        name: studentName,
                        email: user?.dc_email || 'pedro.souza@gmail.com',
                        phone: user?.nr_celular || ''
                    },
                    comment: `CAMUBOX: Troca Armário 013 (${studentName})`,
                    createdAt: paidDate.toISOString(),
                    paymentDate: paidDate.toISOString(),
                });
            }

            // Append mock plan upgrade payments
            if (rentals && rentals.length > 1) {
                const upgradeRental = rentals[1];
                const user = (users || []).find(u => u.id_usuario === upgradeRental.id_usuario);
                const paidDate = new Date(upgradeRental.dt_inicio);
                paidDate.setDate(paidDate.getDate() + 2);
                
                const studentName = user?.nm_usuario || 'Vinicius Morettes Fernandes';

                mockCharges.push({
                    correlationID: `UPG_${upgradeRental.id_locacao}_2`,
                    value: 5000, // R$ 50.00
                    status: 'COMPLETED',
                    customer: {
                        name: studentName,
                        email: user?.dc_email || 'vinimore40@gmail.com',
                        phone: user?.nr_celular || ''
                    },
                    comment: `CAMUBOX: Upgrade Armário 484 (${studentName})`,
                    createdAt: paidDate.toISOString(),
                    paymentDate: paidDate.toISOString(),
                });
            }

            // Append mock contract renewal payments
            if (rentals && rentals.length > 0) {
                const renewalRental = rentals[0];
                const user = (users || []).find(u => u.id_usuario === renewalRental.id_usuario);
                const paidDate = new Date(renewalRental.dt_inicio);
                paidDate.setDate(paidDate.getDate() + 3);
                
                const studentName = user?.nm_usuario || 'Giovanna Santos Di Prinzio';

                mockCharges.push({
                    correlationID: `REN_${renewalRental.id_locacao}`,
                    value: 10000, // R$ 100.00
                    status: 'COMPLETED',
                    customer: {
                        name: studentName,
                        email: user?.dc_email || 'giovanna.sprinzio@gmail.com',
                        phone: user?.nr_celular || ''
                    },
                    comment: `CAMUBOX: Renovação Armário 013 (${studentName})`,
                    createdAt: paidDate.toISOString(),
                    paymentDate: paidDate.toISOString(),
                });
            }

            return mockCharges;
        } catch (e) {
            console.error('Error generating browser mock charges:', e);
            return [];
        }
    };

    useEffect(() => {
        const fetchFinancialData = async () => {
            setIsLoading(true);
            setError(null);
            try {
                // 1. Fetch system configurations
                const { data: configData, error: configErr } = await dbService.settings.get();
                if (configErr) throw configErr;
                setConfig(configData);

                const { data: sessionData } = await supabase.auth.getSession();
                const accessToken = sessionData?.session?.access_token;
                let loadedPending = false;
                if (accessToken) {
                    try {
                        const pendingResponse = await fetch('/api/payment/in-person', {
                            headers: { 'Authorization': `Bearer ${accessToken}` }
                        });
                        if (pendingResponse.ok) {
                            const pendingResult = await pendingResponse.json();
                            setPendingInPerson(pendingResult.payments || []);
                            loadedPending = true;
                        }
                    } catch (e) {
                        console.warn('[AdminPayments] In-person API route unavailable, using direct DB query:', e);
                    }
                }
                
                if (!loadedPending) {
                    const { data: localPending } = await supabase
                        .from('t_transacao')
                        .select('*')
                        .eq('dc_status', 'AGUARDANDO_PAGAMENTO')
                        .eq('tp_meio_pagamento', 'PRESENCIAL')
                        .order('dt_criacao', { ascending: true });
                    setPendingInPerson(localPending || []);
                }

                // 2. Fetch directly from t_transacao in Supabase (incluindo estornos/cancelados para auditoria completa)
                const { data: dbTransactions, error: txErr } = await supabase
                    .from('t_transacao')
                    .select('*')
                    .in('dc_status', ['CONCLUIDO', 'CONFLITO', 'CANCELADO'])
                    .order('dt_pagamento', { ascending: false });
                
                if (txErr) throw txErr;

                let combinedData = [];

                if (dbTransactions && dbTransactions.length > 0) {
                    const formatIsoDate = (isoStr) => {
                        if (!isoStr) return '-';
                        const date = new Date(isoStr);
                        const d = String(date.getDate()).padStart(2, '0');
                        const m = String(date.getMonth() + 1).padStart(2, '0');
                        const y = date.getFullYear();
                        return `${d}/${m}/${y}`;
                    };

                    const formatIsoTime = (isoStr) => {
                        if (!isoStr) return '';
                        const date = new Date(isoStr);
                        const hr = String(date.getHours()).padStart(2, '0');
                        const min = String(date.getMinutes()).padStart(2, '0');
                        return `${hr}:${min}`;
                    };

                    combinedData = dbTransactions.map((tx) => {
                        return {
                            id: tx.id_woovi_charge || tx.id_transacao,
                            transactionId: tx.id_transacao,
                            paymentId: tx.id_woovi_charge,
                            rentalId: tx.id_locacao,
                            dt_pagamento: tx.dt_pagamento || tx.dt_criacao,
                            value: parseFloat(tx.vl_transacao),
                            studentName: tx.nm_usuario || 'Usuário Desconhecido',
                            studentEmail: tx.dc_email || 'Sem e-mail',
                            studentPhone: tx.nr_celular || 'Sem telefone',
                            lockerNumber: tx.cd_armario || null,
                            lockerSize: tx.nm_tamanho || 'Pequeno',
                            lockerFloor: tx.nm_local || 'Térreo',
                            contractType: tx.tp_plano || 'SEMESTRAL',
                            transactionType: tx.tp_operacao || 'Locação',
                            financialStatus: (tx.dc_status === 'CANCELADO' || tx.payload_webhook?.status === 'refunded' || (tx.payload_webhook?.refunds && tx.payload_webhook.refunds.length > 0)) ? 'ESTORNADO' : (tx.dc_status || 'CONCLUIDO'),
                            payloadWebhook: tx.payload_webhook || null,
                            paymentDateFormatted: formatIsoDate(tx.dt_pagamento || tx.dt_criacao),
                            paymentTimeFormatted: formatIsoTime(tx.dt_pagamento || tx.dt_criacao),
                        };
                    });
                } else {
                    // Fallback to browser dev sandbox mock generation
                    console.warn('[Finance Sandbox Warning] No transactions in t_transacao. Using self-healing browser-side mock fallback.');
                    const mockCharges = await generateBrowserMockCharges();
                    
                    const formatIsoDate = (isoStr) => {
                        if (!isoStr) return '-';
                        const date = new Date(isoStr);
                        const d = String(date.getDate()).padStart(2, '0');
                        const m = String(date.getMonth() + 1).padStart(2, '0');
                        const y = date.getFullYear();
                        return `${d}/${m}/${y}`;
                    };

                    const formatIsoTime = (isoStr) => {
                        if (!isoStr) return '';
                        const date = new Date(isoStr);
                        const hr = String(date.getHours()).padStart(2, '0');
                        const min = String(date.getMinutes()).padStart(2, '0');
                        return `${hr}:${min}`;
                    };

                    combinedData = mockCharges.map((charge, idx) => {
                        const comment = charge.comment || '';
                        
                        let parsedLockerNumber = null;
                        let parsedType = null;
                        let parsedStudentName = null;
                        
                        if (comment.startsWith('CAMUBOX:')) {
                            if (comment.includes('Upgrade')) {
                                parsedType = 'Upgrade de Plano';
                            } else if (comment.includes('Troca')) {
                                parsedType = 'Troca de Armário';
                            } else if (comment.includes('Renovação')) {
                                parsedType = 'Renovação de Contrato';
                            } else if (comment.includes('Locação')) {
                                parsedType = 'Locação';
                            }
                            
                            const lockerMatch = comment.match(/Armário\s+([A-Za-z0-9-_]+)/i);
                            if (lockerMatch) parsedLockerNumber = lockerMatch[1];
                            
                            const nameMatch = comment.match(/\(([^)]+)\)$/);
                            if (nameMatch) parsedStudentName = nameMatch[1];
                        }
                        
                        let transactionType = parsedType || 'Locação';
                        const val = parseFloat(charge.value || 0) / 100;
                        
                        let contractType = 'N/A';
                        if (transactionType === 'Upgrade de Plano') {
                            contractType = 'ANUAL';
                        } else if (transactionType === 'Locação' || transactionType === 'Renovação de Contrato') {
                            contractType = val >= 100 ? 'ANUAL' : 'SEMESTRAL';
                        }

                        return {
                            id: charge.correlationID || `TX_${idx}`,
                            dt_pagamento: charge.paymentDate || charge.createdAt,
                            value: val,
                            studentName: charge.customer?.name || parsedStudentName || 'Usuário Desconhecido',
                            studentEmail: charge.customer?.email || 'Sem e-mail',
                            studentPhone: charge.customer?.phone || 'Sem telefone',
                            lockerNumber: parsedLockerNumber,
                            lockerSize: val >= 100 ? 'Grande' : 'Pequeno',
                            lockerFloor: 'Térreo',
                            contractType: contractType,
                            transactionType: transactionType,
                            payloadWebhook: null,
                            paymentDateFormatted: formatIsoDate(charge.paymentDate || charge.createdAt),
                            paymentTimeFormatted: formatIsoTime(charge.paymentDate || charge.createdAt),
                        };
                    });
                }

                setTransactions(combinedData);
            } catch (err) {
                console.error('[Finance Fetch Error]', err);
                setError('Falha ao carregar o extrato financeiro da tabela de transações.');
            } finally {
                setIsLoading(false);
            }
        };

        fetchFinancialData();
    }, []);

    // Helper to format values as BRL Currency
    const formatCurrency = (val) => {
        return parseFloat(val || 0).toLocaleString('pt-BR', { 
            style: 'currency', 
            currency: 'BRL' 
        });
    };

    // Filters and Search Logic
    const filteredTransactions = useMemo(() => {
        return transactions.filter(t => {
            // Search filter
            const matchesSearch = 
                t.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                t.studentEmail.toLowerCase().includes(searchTerm.toLowerCase()) ||
                t.transactionType.toLowerCase().includes(searchTerm.toLowerCase()) ||
                (t.lockerNumber && String(t.lockerNumber).includes(searchTerm));

            // Transaction Type filter
            let matchesType = true;
            if (filters.transactionType !== 'All') {
                matchesType = t.transactionType === filters.transactionType;
            }

            // Status filter
            let matchesStatus = true;
            if (filters.status && filters.status !== 'All') {
                matchesStatus = t.financialStatus === filters.status;
            }

            // Date range filter ("De" e "Até")
            let matchesDate = true;
            if (t.dt_pagamento) {
                const pDate = new Date(t.dt_pagamento);
                const year = pDate.getFullYear();
                const month = String(pDate.getMonth() + 1).padStart(2, '0');
                const day = String(pDate.getDate()).padStart(2, '0');
                const localDateStr = `${year}-${month}-${day}`;

                const matchesStart = !startDate || localDateStr >= startDate;
                const matchesEnd = !endDate || localDateStr <= endDate;
                matchesDate = matchesStart && matchesEnd;
            }

            return matchesSearch && matchesType && matchesStatus && matchesDate;
        });
    }, [transactions, searchTerm, filters, startDate, endDate]);

    // Mercado Pago Fee Config from DB
    const feeConfig = useMemo(() => {
        const pixFee = (config && config.mp_pix_fee !== undefined && config.mp_pix_fee !== null)
            ? parseFloat(config.mp_pix_fee) : 0.99;
        const boletoFee = (config && config.mp_boleto_fee !== undefined && config.mp_boleto_fee !== null)
            ? parseFloat(config.mp_boleto_fee) : 3.49;
        const cardFee = (config && config.mp_card_fee !== undefined && config.mp_card_fee !== null)
            ? parseFloat(config.mp_card_fee) : 4.98;
        return { pixFee, boletoFee, cardFee };
    }, [config]);

    // Detect payment method from payload and return fee info for a single transaction
    const getTransactionFee = (t) => {
        const payload = t.payloadWebhook;
        let paymentMethod = null;

        if (payload) {
            // Mercado Pago API response format
            if (payload.payment_method_id) {
                paymentMethod = payload.payment_method_id;
            }
            // Woovi/OpenPix format (legacy)
            else if (payload.pix) {
                paymentMethod = 'pix';
            }
        }

        // Classify the payment method
        if (paymentMethod) {
            const pm = paymentMethod.toLowerCase();
            if (['bolbradesco', 'ticket', 'pec', 'boleto'].includes(pm)) {
                return {
                    label: 'Boleto',
                    feeAmount: feeConfig.boletoFee,
                    feeDescription: `Tarifa MP (Boleto): -${formatCurrency(feeConfig.boletoFee)}`,
                    netValue: Math.max(0, t.value - feeConfig.boletoFee)
                };
            }
            if (['credit_card', 'debit_card', 'account_money'].includes(pm)) {
                const feeAmount = t.value * (feeConfig.cardFee / 100);
                return {
                    label: `Cartão ${feeConfig.cardFee.toFixed(2)}%`,
                    feeAmount,
                    feeDescription: `Tarifa MP (Cartão ${feeConfig.cardFee.toFixed(2)}%): -${formatCurrency(feeAmount)}`,
                    netValue: t.value - feeAmount
                };
            }
            if (['in_person', 'presencial'].includes(pm)) {
                return {
                    label: 'Presencial',
                    feeAmount: 0,
                    feeDescription: 'Sem tarifa de gateway',
                    netValue: t.value
                };
            }
        }

        // Default: Pix fee (covers Woovi, OpenPix, and legacy transactions)
        const feeAmount = t.value * (feeConfig.pixFee / 100);
        return {
            label: `Pix ${feeConfig.pixFee.toFixed(2)}%`,
            feeAmount,
            feeDescription: `Tarifa MP (Pix ${feeConfig.pixFee.toFixed(2)}%): -${formatCurrency(feeAmount)}`,
            netValue: t.value - feeAmount
        };
    };

    // Financial KPI Metrics
    const metrics = useMemo(() => {
        let totalPaid = 0;
        let totalNet = 0;
        let totalSalesCount = 0;
        let totalRefunded = 0;
        let totalRefundedCount = 0;
        let semestralCount = 0;
        let anualCount = 0;

        transactions.forEach(t => {
            const isRefunded = t.financialStatus === 'ESTORNADO' || t.financialStatus === 'CANCELADO';
            const isConflict = t.financialStatus === 'CONFLITO';

            // Desconsiderar valores estornados das métricas de faturamento e vendas efetivas
            if (isRefunded) {
                totalRefunded += t.value;
                totalRefundedCount++;
                return;
            }

            if (isConflict) return;

            totalPaid += t.value;
            totalNet += getTransactionFee(t).netValue;
            totalSalesCount++;

            if (t.contractType === 'SEMESTRAL') semestralCount++;
            if (t.contractType === 'ANUAL') anualCount++;
        });

        const preferredPlan = semestralCount >= anualCount ? 'Semestral' : 'Anual';

        return {
            totalPaid,
            totalNet,
            totalSalesCount,
            totalRefunded,
            totalRefundedCount,
            preferredPlan
        };
    }, [transactions, feeConfig]);

    // Pagination Logic
    const paginatedTransactions = useMemo(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        return filteredTransactions.slice(startIndex, startIndex + itemsPerPage);
    }, [filteredTransactions, currentPage]);

    const totalPages = Math.ceil(filteredTransactions.length / itemsPerPage);

    // Reset pagination on filter change
    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, filters, startDate, endDate]);

    // Export to Excel handler
    const handleExport = async () => {
        const XLSX = await import('xlsx');
        const rows = filteredTransactions.map(t => {
            const fullDate = t.paymentTimeFormatted ? `${t.paymentDateFormatted} às ${t.paymentTimeFormatted}` : t.paymentDateFormatted;
            const fee = getTransactionFee(t);
            return {
                'ID Transação': t.id,
                'Armário': t.lockerNumber || 'N/A',
                'Andar': t.lockerFloor,
                'Tamanho': t.lockerSize,
                'Aluno': t.studentName,
                'E-mail': t.studentEmail,
                'Operação': t.transactionType,
                'Valor Bruto': formatCurrency(t.value),
                'Método': fee.label,
                'Tarifa Mercado Pago': formatCurrency(fee.feeAmount),
                'Valor Líquido': formatCurrency(fee.netValue),
                'Data do Pagamento': fullDate,
                'Status': t.financialStatus === 'CONFLITO' 
                    ? 'Pago — requer reconciliação' 
                    : (t.financialStatus === 'ESTORNADO' || t.financialStatus === 'CANCELADO' ? 'Estornado' : 'Confirmado (Pago)')
            };
        });

        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Financeiro");
        
        // Define column widths for premium looking spreadsheet
        const maxLens = {};
        rows.forEach(row => {
            Object.keys(row).forEach(key => {
                const val = String(row[key] || '');
                maxLens[key] = Math.max(maxLens[key] || 10, val.length + 3);
            });
        });
        ws['!cols'] = Object.keys(maxLens).map(key => ({ wch: maxLens[key] }));

        XLSX.writeFile(wb, `extrato_camubox_${new Date().toISOString().split('T')[0]}.xlsx`);
    };

    const getTypeClass = (type) => {
        switch (type) {
            case 'Locação': return 'locacao';
            case 'Troca de Armário': return 'troca';
            case 'Upgrade de Plano': return 'upgrade';
            case 'Renovação de Contrato': return 'renovacao';
            default: return 'outros';
        }
    };

    // Display names in proper title case (DB stores them in uppercase)
    const toTitleCase = (str) => {
        if (!str) return '';
        const skipWords = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'na', 'no', 'nas', 'nos', 'a', 'o']);
        return str.toLowerCase().split(' ').map((word, i) => {
            if (i > 0 && skipWords.has(word)) return word;
            return word.charAt(0).toUpperCase() + word.slice(1);
        }).join(' ');
    };

    const handleResolveInPerson = async () => {
        if (!resolutionModal) return;
        setIsResolving(true);
        setError(null);
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const accessToken = sessionData?.session?.access_token;
            if (!accessToken) throw new Error('Sua sessão expirou. Entre novamente.');

            let resolvedSuccess = false;
            try {
                const response = await fetch('/api/payment/in-person', {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${accessToken}`
                    },
                    body: JSON.stringify({
                        transactionId: resolutionModal.payment.id_transacao,
                        action: resolutionModal.action
                    })
                });
                const result = await response.json();
                if (response.ok) {
                    resolvedSuccess = true;
                } else if (response.status !== 404 && response.status !== 500) {
                    throw new Error(result.error || 'Não foi possível concluir a operação.');
                }
            } catch (apiErr) {
                console.warn('[In-person API route error, attempting direct RPC fallback]', apiErr);
            }

            if (!resolvedSuccess) {
                const { data: userData } = await supabase.auth.getUser();
                const { data: dbAdmin } = await supabase.from('t_usuario').select('id_usuario').ilike('dc_email', userData?.user?.email || '').maybeSingle();
                
                const { data: rpcData, error: rpcError } = await supabase.rpc('resolve_in_person_payment', {
                    p_transaction_id: resolutionModal.payment.id_transacao,
                    p_admin_user_id: dbAdmin?.id_usuario || 310,
                    p_action: resolutionModal.action
                });
                if (rpcError) throw rpcError;
            }

            const resolvedPayment = resolutionModal.payment;
            setPendingInPerson((current) => current.filter((item) => item.id_transacao !== resolvedPayment.id_transacao));

            if (resolutionModal.action === 'CONFIRM') {
                const paidAt = new Date();
                setTransactions((current) => [{
                    id: resolvedPayment.id_woovi_charge || resolvedPayment.id_transacao,
                    dt_pagamento: paidAt.toISOString(),
                    value: parseFloat(resolvedPayment.vl_transacao),
                    studentName: resolvedPayment.nm_usuario || 'Usuário Desconhecido',
                    studentEmail: resolvedPayment.dc_email || 'Sem e-mail',
                    studentPhone: resolvedPayment.nr_celular || 'Sem telefone',
                    lockerNumber: resolvedPayment.cd_armario || null,
                    lockerSize: resolvedPayment.nm_tamanho || 'Pequeno',
                    lockerFloor: resolvedPayment.nm_local || 'Térreo',
                    contractType: resolvedPayment.tp_plano || 'SEMESTRAL',
                    transactionType: resolvedPayment.tp_operacao || 'Locação',
                    financialStatus: 'CONCLUIDO',
                    payloadWebhook: { payment_method_id: 'in_person' },
                    paymentDateFormatted: paidAt.toLocaleDateString('pt-BR'),
                    paymentTimeFormatted: paidAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
                }, ...current]);
            }

            setResolutionModal(null);
        } catch (resolveError) {
            console.error('[In-person resolution]', resolveError);
            setError(resolveError.message || 'Não foi possível atualizar o pagamento presencial.');
        } finally {
            setIsResolving(false);
        }
    };

    const handleRefundTransaction = async () => {
        if (!refundModal) return;
        setIsRefunding(true);
        setError(null);
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const accessToken = sessionData?.session?.access_token;
            if (!accessToken) throw new Error('Sua sessão expirou. Entre novamente.');

            const response = await fetch('/api/payment/refund', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${accessToken}`
                },
                body: JSON.stringify({
                    transactionId: refundModal.transactionId,
                    paymentId: refundModal.id,
                    reason: 'Estorno solicitado via painel administrativo'
                })
            });

            let result = {};
            const textResponse = await response.text();
            try {
                result = textResponse ? JSON.parse(textResponse) : {};
            } catch (jsonErr) {
                console.warn('[Refund API Non-JSON response]', textResponse);
                result = { error: `Servidor retornou resposta inesperada (${response.status})` };
            }

            if (!response.ok) {
                throw new Error(result.error || `Erro HTTP ${response.status} ao processar estorno.`);
            }

            // Atualizar transação localmente para ESTORNADO
            setTransactions((current) => current.map((t) => {
                if (t.id === refundModal.id || (t.transactionId && t.transactionId === refundModal.transactionId)) {
                    return { ...t, financialStatus: 'ESTORNADO' };
                }
                return t;
            }));

            setRefundSuccessMsg(`Pagamento de ${formatCurrency(refundModal.value)} estornado com sucesso!`);
            setTimeout(() => setRefundSuccessMsg(''), 5000);
            setRefundModal(null);
        } catch (err) {
            console.error('[Refund Error]', err);
            setError(err.message || 'Erro ao processar estorno.');
        } finally {
            setIsRefunding(false);
        }
    };

    // Helpers for In-Person Drawer
    const getRemainingTime = (isoExpiry) => {
        if (!isoExpiry) return null;
        const expiry = new Date(isoExpiry);
        const now = new Date();
        const diffMs = expiry - now;
        if (diffMs <= 0) return { text: 'Expirado', isUrgent: true, isExpired: true };
        const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
        const diffDays = Math.floor(diffHours / 24);
        if (diffDays >= 1) {
            return { text: `${diffDays} ${diffDays === 1 ? 'dia restante' : 'dias restantes'}`, isUrgent: diffDays <= 1 };
        }
        return { text: `${Math.max(1, diffHours)}h restantes`, isUrgent: true };
    };

    const formatDisplayPhone = (phone) => {
        if (!phone) return null;
        const digits = String(phone).replace(/\D/g, '');
        if (digits.length === 11) {
            return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
        }
        if (digits.length === 10) {
            return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
        }
        return phone;
    };

    const filteredPendingInPerson = useMemo(() => {
        if (!drawerSearch.trim()) return pendingInPerson;
        const q = drawerSearch.toLowerCase();
        return pendingInPerson.filter(p => 
            (p.nm_usuario && p.nm_usuario.toLowerCase().includes(q)) ||
            (p.cd_armario && String(p.cd_armario).includes(q)) ||
            (p.dc_email && p.dc_email.toLowerCase().includes(q)) ||
            (p.tp_operacao && p.tp_operacao.toLowerCase().includes(q))
        );
    }, [pendingInPerson, drawerSearch]);

    const totalPendingValue = useMemo(() => {
        return pendingInPerson.reduce((acc, curr) => acc + parseFloat(curr.vl_transacao || 0), 0);
    }, [pendingInPerson]);

    // Close drawer on ESC & lock body/html scroll to prevent background scrolling
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && isDrawerOpen) {
                setIsDrawerOpen(false);
            }
        };

        if (isDrawerOpen) {
            document.documentElement.classList.add('drawer-open-locked');
            document.body.classList.add('drawer-open-locked');
            window.addEventListener('keydown', handleKeyDown);
        } else {
            document.documentElement.classList.remove('drawer-open-locked');
            document.body.classList.remove('drawer-open-locked');
        }

        return () => {
            document.documentElement.classList.remove('drawer-open-locked');
            document.body.classList.remove('drawer-open-locked');
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isDrawerOpen]);

    return (
        <div className="admin-payments premium-theme">
            <header className="page-header">
                <div className="header-text">
                    <h1>Extrato Financeiro</h1>
                    <p>Controle real de entradas Pix, taxas de trocas de armários e upgrades de planos.</p>
                </div>
                <div className="header-actions-group">
                    <button 
                        className={`in-person-drawer-trigger ${pendingInPerson.length > 0 ? 'has-pending' : ''}`}
                        onClick={() => setIsDrawerOpen(true)}
                        title="Ver pagamentos presenciais pendentes"
                    >
                        <HandCoins size={18} />
                        <span className="trigger-label">Presenciais Pendentes</span>
                        {pendingInPerson.length > 0 && (
                            <span className="trigger-badge-pill">{pendingInPerson.length}</span>
                        )}
                    </button>
                    <button className="export-btn-premium" onClick={handleExport} disabled={filteredTransactions.length === 0}>
                        <Download size={18} />
                        Exportar Excel
                    </button>
                </div>
            </header>

            {/* Error Message */}
            {error && (
                <div className="error-banner card" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px', background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: '16px', color: '#b91c1c', marginBottom: '2rem' }}>
                    <AlertTriangle size={24} />
                    <div>
                        <h4 style={{ margin: 0, fontWeight: 700 }}>Erro ao carregar dados</h4>
                        <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem' }}>{error}</p>
                    </div>
                </div>
            )}

            {/* SLIDE-OVER DRAWER FOR IN-PERSON PAYMENTS */}
            {isDrawerOpen && (
                <div className="in-person-drawer-overlay" onClick={() => setIsDrawerOpen(false)}>
                    <aside 
                        className="in-person-drawer-panel"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="drawer-header">
                            <div className="drawer-header-title">
                                <div className="drawer-icon-bubble">
                                    <HandCoins size={22} />
                                </div>
                                <div>
                                    <h2>Pagamentos Presenciais</h2>
                                    <p>
                                        {pendingInPerson.length === 0 
                                            ? 'Nenhuma pendência no momento' 
                                            : `${pendingInPerson.length} ${pendingInPerson.length === 1 ? 'solicitação aguardando' : 'solicitações aguardando'} conferência`
                                        }
                                    </p>
                                </div>
                            </div>
                            <button 
                                className="drawer-close-btn" 
                                onClick={() => setIsDrawerOpen(false)}
                                title="Fechar painel (ESC)"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {pendingInPerson.length > 0 && (
                            <div className="drawer-search-bar">
                                <Search size={16} className="drawer-search-icon" />
                                <input 
                                    type="text"
                                    placeholder="Buscar por aluno ou armário..."
                                    value={drawerSearch}
                                    onChange={(e) => setDrawerSearch(e.target.value)}
                                />
                                {drawerSearch && (
                                    <button className="drawer-search-clear" onClick={() => setDrawerSearch('')}>
                                        <X size={14} />
                                    </button>
                                )}
                            </div>
                        )}

                        <div className="drawer-content-scroll">
                            {filteredPendingInPerson.length > 0 ? (
                                <div className="drawer-cards-list">
                                    {filteredPendingInPerson.map((payment) => {
                                        const remaining = getRemainingTime(payment.dt_expiracao);
                                        const lockerNum = String(payment.cd_armario || '---').padStart(3, '0');
                                        const opType = payment.tp_operacao || 'Locação';
                                        
                                        return (
                                            <div className="drawer-payment-card" key={payment.id_transacao}>
                                                <div className="card-top-row">
                                                    <div className="card-locker-main">
                                                        <div className="card-locker-avatar">
                                                            <HandCoins size={18} />
                                                        </div>
                                                        <div className="card-locker-titles">
                                                            <span className="card-locker-id">Armário #{lockerNum}</span>
                                                            <span className={`status-tag-camu ${getTypeClass(opType)}`}>
                                                                {opType.toUpperCase()}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    {remaining && (
                                                        <span className={`card-expiry-badge ${remaining.isUrgent ? 'urgent' : ''}`}>
                                                            <Clock size={12} />
                                                            <span>{remaining.text}</span>
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="card-body">
                                                    <h3 className="card-student-name">
                                                        {toTitleCase(payment.nm_usuario || 'Usuário Desconhecido')}
                                                    </h3>
                                                    
                                                    <div className="card-specs-row">
                                                        <span className="spec-item-badge">{payment.nm_local || 'Térreo'}</span>
                                                        <span className="spec-item-badge">{payment.nm_tamanho || 'Pequeno'}</span>
                                                        <span className="spec-item-badge">{payment.tp_plano || 'SEMESTRAL'}</span>
                                                    </div>

                                                    <div className="card-contacts">
                                                        {payment.nr_celular && (
                                                            <a 
                                                                href={`https://wa.me/55${String(payment.nr_celular).replace(/\D/g, '')}`} 
                                                                target="_blank" 
                                                                rel="noopener noreferrer"
                                                                className="contact-link"
                                                                title="Abrir WhatsApp do aluno"
                                                            >
                                                                <Phone size={13} />
                                                                <span>{formatDisplayPhone(payment.nr_celular)}</span>
                                                            </a>
                                                        )}
                                                        {payment.dc_email && (
                                                            <span className="contact-item" title={payment.dc_email}>
                                                                <Mail size={13} />
                                                                <span className="contact-text-truncate">{payment.dc_email}</span>
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="card-footer-row">
                                                    <div className="card-price-block">
                                                        <span className="price-label">Valor a receber</span>
                                                        <strong className="price-amount">{formatCurrency(payment.vl_transacao)}</strong>
                                                    </div>
                                                    <div className="card-actions-group">
                                                        <button 
                                                            className="btn-drawer-cancel"
                                                            onClick={() => setResolutionModal({ payment, action: 'CANCEL' })}
                                                            title="Cancelar esta reserva"
                                                        >
                                                            Cancelar
                                                        </button>
                                                        <button 
                                                            className="btn-drawer-confirm"
                                                            onClick={() => setResolutionModal({ payment, action: 'CONFIRM' })}
                                                            title="Confirmar pagamento e ativar armário"
                                                        >
                                                            <CheckCircle2 size={16} />
                                                            <span>Confirmar</span>
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="drawer-empty-state">
                                    <div className="empty-icon-circle">
                                        <CheckCircle2 size={36} />
                                    </div>
                                    <h3>Tudo em dia!</h3>
                                    <p>
                                        {drawerSearch 
                                            ? 'Nenhum resultado encontrado para a sua busca.' 
                                            : 'Não há pagamentos presenciais pendentes aguardando conferência no balcão.'
                                        }
                                    </p>
                                </div>
                            )}
                        </div>

                        {pendingInPerson.length > 0 && (
                            <div className="drawer-footer-summary">
                                <div className="summary-left">
                                    <span>Total Pendente</span>
                                    <small>{pendingInPerson.length} {pendingInPerson.length === 1 ? 'solicitação' : 'solicitações'}</small>
                                </div>
                                <strong className="summary-total-val">{formatCurrency(totalPendingValue)}</strong>
                            </div>
                        )}
                    </aside>
                </div>
            )}

            {/* KPI Cards Row */}
            <div className="financial-stats-grid">
                <div className="mini-stat-card card">
                    <div className="mini-stat-icon" style={{ backgroundColor: '#f0fdf4', color: '#166534', borderColor: '#bbf7d0' }}>
                        <DollarSign size={28} />
                    </div>
                    <div className="mini-stat-content">
                        <p className="mini-stat-label">Faturamento Bruto</p>
                        <h3 className="mini-stat-value">
                            {isLoading ? <Loader2 className="spinner animate-spin" size={20} /> : formatCurrency(metrics.totalPaid)}
                        </h3>
                    </div>
                </div>

                <div className="mini-stat-card card">
                    <div className="mini-stat-icon" style={{ backgroundColor: '#ecfdf5', color: '#047857', borderColor: '#a7f3d0' }}>
                        <TrendingUp size={28} />
                    </div>
                    <div className="mini-stat-content">
                        <p className="mini-stat-label">Faturamento Líquido</p>
                        <h3 className="mini-stat-value" style={{ color: '#047857' }}>
                            {isLoading ? <Loader2 className="spinner animate-spin" size={20} /> : formatCurrency(metrics.totalNet)}
                        </h3>
                    </div>
                </div>

                <div className="mini-stat-card card">
                    <div className="mini-stat-icon" style={{ backgroundColor: '#eff6ff', color: '#1e40af', borderColor: '#dbeafe' }}>
                        <CreditCard size={28} />
                    </div>
                    <div className="mini-stat-content">
                        <p className="mini-stat-label">Total de Recebimentos</p>
                        <h3 className="mini-stat-value">
                            {isLoading ? <Loader2 className="spinner animate-spin" size={20} /> : metrics.totalSalesCount}
                        </h3>
                    </div>
                </div>
            </div>

            {/* Filter Bar */}
            <div className="finance-filters-bar">
                <div className="search-group">
                    <Search className="search-icon" size={20} />
                    <input
                        type="text"
                        placeholder="Buscar por nome, armário ou operação..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>

                <CustomSelect
                    icon={<Filter size={18} />}
                    label="Operação"
                    value={filters.transactionType}
                    options={{
                        'All': 'Todas as Operações',
                        'Locação': 'Novas Locações',
                        'Troca de Armário': 'Trocas de Armário',
                        'Upgrade de Plano': 'Upgrades de Plano',
                        'Renovação de Contrato': 'Renovações de Contrato'
                    }}
                    onChange={(val) => setFilters({ ...filters, transactionType: val })}
                />

                <CustomSelect
                    icon={<CheckCircle2 size={18} />}
                    label="Status"
                    value={filters.status || 'All'}
                    options={{
                        'All': 'Todos os Status',
                        'CONCLUIDO': 'Aprovados',
                        'ESTORNADO': 'Estornados',
                        'CONFLITO': 'Reconciliação'
                    }}
                    onChange={(val) => setFilters({ ...filters, status: val })}
                />

                <div className="finance-date-filter-wrapper">
                    <div className="date-input-container">
                        <Calendar className="finance-date-icon" size={18} />
                        <div className="date-input-field-group">
                            <span className="date-input-label">De</span>
                            <input
                                type="date"
                                className="premium-date-input"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                            />
                        </div>
                        {startDate && (
                            <button 
                                className="clear-date-btn" 
                                onClick={() => setStartDate('')}
                                title="Limpar data inicial"
                            >
                                <X size={16} />
                            </button>
                        )}
                    </div>
                </div>

                <div className="finance-date-filter-wrapper">
                    <div className="date-input-container">
                        <Calendar className="finance-date-icon" size={18} />
                        <div className="date-input-field-group">
                            <span className="date-input-label">Até</span>
                            <input
                                type="date"
                                className="premium-date-input"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                            />
                        </div>
                        {endDate && (
                            <button 
                                className="clear-date-btn" 
                                onClick={() => setEndDate('')}
                                title="Limpar data final"
                            >
                                <X size={16} />
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Data Area */}
            <div className="data-container">
                <div className="inspection-container card">
                    {isLoading ? (
                        <div className="loading-state" style={{ padding: '40px', textAlign: 'center' }}>
                            <Loader2 className="spinner animate-spin" size={40} />
                            <p style={{ marginTop: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>Carregando transações...</p>
                        </div>
                    ) : (
                        <table className="inspection-table-simple">
                            <thead>
                                <tr>
                                    <th>Armário</th>
                                    <th>Pagador</th>
                                    <th>Operação</th>
                                    <th>Valor Pago</th>
                                    <th>Data do Pagamento</th>
                                    <th style={{ textAlign: 'right', paddingRight: '16px' }}>Ações</th>
                                </tr>
                            </thead>
                            <tbody>
                                    {paginatedTransactions.map((t) => (
                                        <tr key={t.id} className={`row-type-${getTypeClass(t.transactionType)}`}>
                                            <td className="col-armario">
                                                {t.lockerNumber ? (
                                                    <div className="unified-locker-badge">
                                                        <span className="locker-id-part">{String(t.lockerNumber).padStart(3, '0')}</span>
                                                        <div className="floor-part">
                                                            <span>{t.lockerFloor || 'Térreo'}</span>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="unified-locker-badge no-locker">
                                                        <span className="locker-id-part" style={{ background: '#cbd5e1', color: '#475569' }}>N/A</span>
                                                        <div className="floor-part">
                                                            <span>Sem Armário</span>
                                                        </div>
                                                    </div>
                                                )}
                                            </td>
                                            
                                            <td className="col-user">
                                                <div className="info-item">
                                                    <UserIcon size={14} className="icon-sub" />
                                                    <span className="txt-main">{toTitleCase(t.studentName)}</span>
                                                </div>
                                            </td>

                                            <td className="col-type">
                                                <div className="info-item">
                                                    <span className={`transaction-type-badge ${getTypeClass(t.transactionType)}`}>
                                                        {t.transactionType}
                                                    </span>
                                                    {t.financialStatus === 'CONFLITO' && (
                                                        <span className="reconciliation-badge">Requer reconciliação</span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="col-value">
                                                <div className="value-display-wrapper">
                                                    <span className="value-gross">{formatCurrency(t.value)}</span>
                                                    <span className="value-fee-desktop">{getTransactionFee(t).feeDescription}</span>
                                                    <span className="value-net">
                                                        <span className="value-net-prefix">Líq: </span>{formatCurrency(getTransactionFee(t).netValue)}
                                                    </span>
                                                </div>
                                            </td>

                                            <td className="col-date">
                                                <div className="info-item date-info-item">
                                                    <Calendar size={14} className="icon-sub" />
                                                    <div className="date-time-stack">
                                                        <span className="date-text">{t.paymentDateFormatted}</span>
                                                        {t.paymentTimeFormatted && (
                                                            <span className="time-text">{t.paymentTimeFormatted}</span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="col-actions">
                                                <div className="actions-cell-content">
                                                    <div className="card-status-wrapper">
                                                        {t.financialStatus === 'ESTORNADO' || t.financialStatus === 'CANCELADO' ? (
                                                            <span className="card-status-pill status-refunded">
                                                                <span className="status-dot"></span>
                                                                <span>Estornado</span>
                                                            </span>
                                                        ) : (
                                                            <span className="card-status-pill status-completed">
                                                                <span className="status-dot"></span>
                                                                <span>Concluído</span>
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="card-action-slot">
                                                        {t.financialStatus !== 'ESTORNADO' && t.financialStatus !== 'CANCELADO' ? (
                                                            <button 
                                                                className="btn-refund-icon-action"
                                                                onClick={() => setRefundModal(t)}
                                                                title="Estornar pagamento"
                                                                aria-label="Estornar pagamento"
                                                            >
                                                                <RefundCoinIcon size={14} />
                                                                <span className="mobile-btn-text">Estornar</span>
                                                            </button>
                                                        ) : (
                                                            <span className="badge-refunded desktop-only" title="Pagamento estornado com sucesso">
                                                                <RefundCoinIcon size={13} />
                                                                <span>Estornado</span>
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    {filteredTransactions.length === 0 && (
                                        <tr>
                                            <td colSpan="6" className="empty-state" style={{ textAlign: 'center', padding: '3rem 1rem' }}>
                                                <div className="finance-empty-state">
                                                    <AlertTriangle size={48} style={{ marginBottom: '1rem', opacity: 0.5 }} />
                                                    <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#1e293b', fontWeight: 700 }}>Nenhum pagamento encontrado</h3>
                                                    <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.9rem', color: '#64748b' }}>Ajuste os filtros ou o termo de busca e tente novamente.</p>
                                                </div>
                                            </td>
                                        </tr>
                                    )}
                            </tbody>
                        </table>
                    )}
                </div>

                {/* Pagination */}
                {!isLoading && filteredTransactions.length > 0 && (
                    <div className="pagination-wrapper">
                        <div className="pagination-info">
                            Mostrando <strong>{(currentPage - 1) * itemsPerPage + 1}</strong> - <strong>{Math.min(currentPage * itemsPerPage, filteredTransactions.length)}</strong> de <strong>{filteredTransactions.length}</strong> transações
                        </div>
                        
                        <div className="pagination-controls simple">
                            <button 
                                className="pagination-btn"
                                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                disabled={currentPage === 1}
                            >
                                <ChevronLeft size={18} />
                                <span className="btn-text">Anterior</span>
                            </button>
                            
                            <div className="pagination-status">
                                <span className="mobile-only">Pág. </span>
                                <span className="desktop-only">Página </span>
                                <strong>{currentPage}</strong> de <strong>{totalPages}</strong>
                            </div>
                            
                            <button 
                                className="pagination-btn"
                                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                                disabled={currentPage === totalPages}
                            >
                                <span className="btn-text">Próximo</span>
                                <ChevronRight size={18} />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {resolutionModal && (
                <div className="action-modal-overlay" onMouseDown={() => !isResolving && setResolutionModal(null)}>
                    <div className="action-modal-card" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
                        <div className={`modal-icon-container ${resolutionModal.action === 'CONFIRM' ? 'success' : 'confirm'}`}>
                            {resolutionModal.action === 'CONFIRM' ? <CheckCircle2 size={32} /> : <AlertTriangle size={32} />}
                        </div>
                        <h3>{resolutionModal.action === 'CONFIRM' ? 'Confirmar recebimento?' : 'Cancelar solicitação?'}</h3>
                        <p>
                            {resolutionModal.action === 'CONFIRM'
                                ? <>Confirme que recebeu <strong>{formatCurrency(resolutionModal.payment.vl_transacao)}</strong> de <strong>{toTitleCase(resolutionModal.payment.nm_usuario)}</strong>.</>
                                : <>A reserva presencial de <strong>{toTitleCase(resolutionModal.payment.nm_usuario)}</strong> será cancelada.</>}
                        </p>
                        <div className="modal-footer-actions">
                            <button className="modal-btn-cancel" onClick={() => setResolutionModal(null)} disabled={isResolving}>Voltar</button>
                            <button className={`modal-btn-confirm ${resolutionModal.action === 'CONFIRM' ? 'primary' : 'danger'}`} onClick={handleResolveInPerson} disabled={isResolving}>
                                {isResolving && <Loader2 className="animate-spin" size={18} />}
                                {resolutionModal.action === 'CONFIRM' ? 'Confirmar pagamento' : 'Cancelar solicitação'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {refundModal && (
                <div className="action-modal-overlay" onMouseDown={() => !isRefunding && setRefundModal(null)}>
                    <div className="action-modal-card" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
                        <div className="modal-icon-container error">
                            <RefundCoinIcon size={30} />
                        </div>
                        <h3>Confirmar Estorno?</h3>
                        <p className="modal-intro-text">
                            Esta ação processará o reembolso no gateway e é irreversível.
                        </p>

                        <div className="refund-summary-box">
                            <div className="refund-summary-line">
                                <span className="label">Aluno</span>
                                <strong className="val">{toTitleCase(refundModal.studentName)}</strong>
                            </div>
                            {refundModal.lockerNumber && (
                                <div className="refund-summary-line">
                                    <span className="label">Armário</span>
                                    <strong className="val">#{String(refundModal.lockerNumber).padStart(3, '0')}</strong>
                                </div>
                            )}
                            <div className="refund-summary-line">
                                <span className="label">Operação</span>
                                <strong className="val">{refundModal.transactionType}</strong>
                            </div>
                            <div className="refund-summary-line highlight-val">
                                <span className="label">Valor do Estorno</span>
                                <strong className="val val-red">{formatCurrency(refundModal.value)}</strong>
                            </div>
                            <div className="refund-summary-disclaimer">
                                <AlertTriangle size={13} />
                                <span>Reembolso via Mercado Pago • Armário liberado para vistoria</span>
                            </div>
                        </div>

                        <div className="modal-footer-actions">
                            <button className="modal-btn-cancel" onClick={() => setRefundModal(null)} disabled={isRefunding}>
                                Voltar
                            </button>
                            <button className="modal-btn-confirm danger" onClick={handleRefundTransaction} disabled={isRefunding}>
                                {isRefunding && <Loader2 className="animate-spin" size={18} />}
                                Confirmar Estorno
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminPayments;
