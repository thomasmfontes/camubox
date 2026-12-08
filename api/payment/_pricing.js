import { createClient } from '@supabase/supabase-js';

export const createServerClient = () => {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Supabase server configuration missing');
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
};

export const authenticateUser = async (supabase, req, requireAdmin = false) => {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return { error: 'Autenticação necessária', status: 401 };

  const { data: authData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !authData?.user?.email) {
    return { error: 'Sessão inválida ou expirada', status: 401 };
  }

  const { data: dbUser, error: userError } = await supabase
    .from('t_usuario')
    .select('id_usuario, nm_usuario, dc_email, nr_celular, is_adm')
    .ilike('dc_email', authData.user.email)
    .maybeSingle();

  if (userError) throw userError;
  if (!dbUser) return { error: 'Usuário CAMUBOX não encontrado', status: 403 };
  if (requireAdmin && !dbUser.is_adm) {
    return { error: 'Acesso restrito para administradores', status: 403 };
  }

  return { user: dbUser };
};

export const calculateEconomicPrice = (rawVal, isEconomic, discountPercent) => {
  if (!rawVal) return 0;
  if (!isEconomic || !discountPercent) return Number(rawVal);
  const discounted = Number(rawVal) * (1 - Number(discountPercent) / 100);
  return Math.round(discounted);
};

export const normalizeCorrelationID = (rawCorrelationID) => {
  let clean = String(rawCorrelationID || '').trim();
  if (!clean) return '';

  // Remover sufixo timestamp (e.g. _1794412345678)
  const parts = clean.split('_');
  if (parts.length > 1) {
    const lastPart = parts[parts.length - 1];
    if (/^\d{10,}$/.test(lastPart)) {
      clean = parts.slice(0, -1).join('_');
    }
  }

  if (clean.startsWith('REG_')) {
    clean = clean.substring(4);
  }

  return clean;
};

export const calculateCouponDiscount = async (supabase, couponId, baseVal) => {
  if (!couponId) return 0;

  const { data: coupon, error } = await supabase
    .from('t_cupom')
    .select('*')
    .eq('id_cupom', couponId)
    .maybeSingle();

  if (error) throw error;
  if (!coupon || !coupon.is_ativo) return 0;

  if (coupon.dt_validade && new Date(coupon.dt_validade) < new Date()) {
    return 0;
  }

  if (coupon.nr_limite_usos !== null && coupon.nr_limite_usos !== undefined) {
    if (Number(coupon.nr_usos_atuais || 0) >= Number(coupon.nr_limite_usos)) {
      return 0;
    }
  }

  const codeUpper = String(coupon.cd_codigo || '').trim().toUpperCase();
  if (codeUpper === 'HOMOLOG1REAL') {
    return Math.round(Math.max(0, baseVal - 1.0) * 100) / 100;
  }

  let discount = 0;
  if (coupon.tp_desconto === 'PORCENTAGEM') {
    discount = (baseVal * Number(coupon.vl_desconto)) / 100;
  } else if (coupon.tp_desconto === 'PRECO_FIXO') {
    discount = Math.max(0, baseVal - Number(coupon.vl_desconto));
  } else {
    discount = Math.min(baseVal, Number(coupon.vl_desconto));
  }

  return Math.round(discount * 100) / 100;
};

export const calculateOfficialPriceBRL = async (supabase, rawCorrelationID, user) => {
  const cleanID = normalizeCorrelationID(rawCorrelationID);
  if (!cleanID) {
    throw new Error('Identificador da operação inválido');
  }

  const { data: configData, error: configError } = await supabase
    .from('t_configuracao')
    .select('*')
    .limit(1)
    .maybeSingle();
  if (configError) throw configError;
  const config = configData || {};

  let valueBRL = 0;

  const excMatch = cleanID.match(/^EXC_(\d+)_(\d+)_(\d+)$/);
  const upgMatch = cleanID.match(/^UPG_(\d+)_2$/);
  const renMatch = cleanID.match(/^REN_(\d+)$/);
  const regMatch = cleanID.match(/^(\d+)$/);

  if (excMatch) {
    const rentalId = Number(excMatch[1]);
    const oldLockerId = Number(excMatch[2]);

    const { data: rental, error } = await supabase
      .from('t_locacao')
      .select('id_locacao, id_usuario, id_status, id_armario')
      .eq('id_locacao', rentalId)
      .maybeSingle();
    if (error) throw error;

    const isOwnerOrAdmin = rental && (rental.id_usuario === user.id_usuario || user.is_adm);
    if (!isOwnerOrAdmin || rental.id_status !== 1 || rental.id_armario !== oldLockerId) {
      throw new Error('Solicitação de troca inválida ou não autorizada');
    }

    valueBRL = Number(config.vl_taxa_troca ?? 20);
  } else if (upgMatch) {
    const rentalId = Number(upgMatch[1]);

    const { data: rental, error } = await supabase
      .from('t_locacao')
      .select('id_locacao, id_usuario, id_status, id_armario')
      .eq('id_locacao', rentalId)
      .maybeSingle();
    if (error) throw error;

    const isOwnerOrAdmin = rental && (rental.id_usuario === user.id_usuario || user.is_adm);
    if (!isOwnerOrAdmin || rental.id_status !== 1) {
      throw new Error('Solicitação de upgrade inválida ou não autorizada');
    }

    const { data: locker, error: lockerError } = await supabase
      .from('v_armario')
      .select('nm_tamanho, nm_posicao')
      .eq('id_armario', rental.id_armario)
      .maybeSingle();
    if (lockerError) throw lockerError;
    if (!locker) throw new Error('Armário não encontrado');

    const isSmall = String(locker.nm_tamanho || '').toLowerCase() === 'pequeno';
    const posLabel = String(locker.nm_posicao || '').toUpperCase();
    const isEconomic = posLabel.includes('BAIXO');
    const discountPct = isEconomic ? (Number(config.pc_desconto_posicao_baixa) || 25) : 0;

    const rawSem = Number(isSmall ? config.vl_pequeno_semestral : config.vl_grande_semestral);
    const rawAnn = Number(isSmall ? config.vl_pequeno_anual : config.vl_grande_anual);
    const semester = calculateEconomicPrice(rawSem, isEconomic, discountPct);
    const annual = calculateEconomicPrice(rawAnn, isEconomic, discountPct);

    valueBRL = Math.max(0, annual - semester);
  } else if (renMatch || regMatch) {
    const rentalId = Number((renMatch || regMatch)[1]);

    const { data: rental, error } = await supabase
      .from('t_locacao')
      .select('id_locacao, id_usuario, id_status, id_armario, id_tipo, id_cupom, vl_desconto_aplicado')
      .eq('id_locacao', rentalId)
      .maybeSingle();
    if (error) throw error;

    const isOwnerOrAdmin = rental && (rental.id_usuario === user.id_usuario || user.is_adm);
    if (!isOwnerOrAdmin) {
      throw new Error('Locação inválida ou não autorizada');
    }

    const { data: locker, error: lockerError } = await supabase
      .from('v_armario')
      .select('nm_tamanho, nm_posicao')
      .eq('id_armario', rental.id_armario)
      .maybeSingle();
    if (lockerError) throw lockerError;
    if (!locker) throw new Error('Armário não encontrado');

    const isSmall = String(locker.nm_tamanho || '').toLowerCase() === 'pequeno';
    const posLabel = String(locker.nm_posicao || '').toUpperCase();
    const isEconomic = posLabel.includes('BAIXO');
    const discountPct = isEconomic ? (Number(config.pc_desconto_posicao_baixa) || 25) : 0;

    const typeId = Number(rental.id_tipo);
    let rawBase = 0;
    if (typeId === 3) {
      rawBase = isSmall ? (config.vl_pequeno_mensal ?? 25) : (config.vl_grande_mensal ?? 35);
    } else if (typeId === 4) {
      rawBase = isSmall ? (config.vl_pequeno_trimestral ?? 45) : (config.vl_grande_trimestral ?? 65);
    } else if (typeId === 2) {
      rawBase = isSmall ? (config.vl_pequeno_anual ?? 100) : (config.vl_grande_anual ?? 150);
    } else {
      rawBase = isSmall ? (config.vl_pequeno_semestral ?? 70) : (config.vl_grande_semestral ?? 100);
    }

    const baseVal = calculateEconomicPrice(rawBase, isEconomic, discountPct);
    const couponDiscount = rental.id_cupom
      ? await calculateCouponDiscount(supabase, rental.id_cupom, baseVal)
      : 0;

    valueBRL = Math.round(Math.max(0, baseVal - couponDiscount) * 100) / 100;
  } else {
    throw new Error('Operação de pagamento não suportada');
  }

  if (!Number.isFinite(valueBRL) || valueBRL <= 0) {
    throw new Error('Valor oficial da operação inválido ou zerado');
  }

  return valueBRL;
};
