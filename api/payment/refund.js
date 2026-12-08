import { createClient } from '@supabase/supabase-js';

const createServerClient = () => {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) throw new Error('Supabase server configuration missing');

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
};

const authenticateAdmin = async (supabase, req) => {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return { error: 'Autenticação necessária', status: 401 };

  const { data: authData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !authData?.user?.email) return { error: 'Sessão inválida', status: 401 };

  const { data: dbUser, error: userError } = await supabase
    .from('t_usuario')
    .select('id_usuario, nm_usuario, dc_email, is_adm')
    .ilike('dc_email', authData.user.email)
    .maybeSingle();

  if (userError) throw userError;
  if (!dbUser || !dbUser.is_adm) {
    return { error: 'Acesso restrito para administradores', status: 403 };
  }

  return { user: dbUser };
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN;
  if (!accessToken) {
    return res.status(500).json({ error: 'MERCADO_PAGO_ACCESS_TOKEN not configured' });
  }

  try {
    const supabase = createServerClient();
    const auth = await authenticateAdmin(supabase, req);
    if (auth.error) return res.status(auth.status).json({ error: auth.error });

    const { paymentId, transactionId, reason } = req.body || {};
    if (!paymentId && !transactionId) {
      return res.status(400).json({ error: 'paymentId ou transactionId é obrigatório' });
    }

    let targetTx = null;
    if (transactionId) {
      const { data: tx } = await supabase
        .from('t_transacao')
        .select('*')
        .eq('id_transacao', transactionId)
        .maybeSingle();
      targetTx = tx;
    } else if (paymentId) {
      const { data: tx } = await supabase
        .from('t_transacao')
        .select('*')
        .eq('id_woovi_charge', String(paymentId))
        .maybeSingle();
      targetTx = tx;
    }

    const mpPaymentId = paymentId || targetTx?.id_woovi_charge;
    let mpRefundData = null;

    // Se houver um ID numérico de pagamento no Mercado Pago, solicitar estorno via API oficial
    if (mpPaymentId && /^\d+$/.test(String(mpPaymentId))) {
      const mpResponse = await fetch(`https://api.mercadopago.com/v1/payments/${mpPaymentId}/refunds`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Idempotency-Key': `REFUND_${mpPaymentId}_${Date.now()}`
        },
        body: JSON.stringify(reason ? { reason } : {})
      });

      const mpJson = await mpResponse.json();
      if (!mpResponse.ok) {
        // Se já estiver estornado no Mercado Pago, tolerar e seguir com atualização local
        if (mpJson.message?.includes('refunded') || mpJson.status === 400) {
          console.warn('[Mercado Pago Refund Warning]', mpJson);
        } else {
          console.error('[Mercado Pago Refund Error]', mpJson);
          return res.status(mpResponse.status).json({
            error: mpJson.message || 'Erro ao processar estorno no Mercado Pago',
            details: mpJson
          });
        }
      } else {
        mpRefundData = mpJson;
      }
    }

    // Atualizar transação no banco para CANCELADO (enum válido no Postgres)
    if (targetTx) {
      const updatedWebhook = {
        ...(targetTx.payload_webhook || {}),
        refunds: mpRefundData ? [mpRefundData] : (targetTx.payload_webhook?.refunds || []),
        status: 'refunded'
      };

      await supabase
        .from('t_transacao')
        .update({
          dc_status: 'CANCELADO',
          dc_comentario: targetTx.dc_comentario?.includes('[ESTORNADO]') 
            ? targetTx.dc_comentario 
            : `[ESTORNADO via Mercado Pago] ${targetTx.dc_comentario || ''}`.trim(),
          payload_webhook: updatedWebhook
        })
        .eq('id_transacao', targetTx.id_transacao);

      // Se houver locação vinculada, desativar locação e liberar armário
      if (targetTx.id_locacao) {
        const { data: rental } = await supabase
          .from('t_locacao')
          .select('id_locacao, id_armario')
          .eq('id_locacao', targetTx.id_locacao)
          .maybeSingle();

        if (rental) {
          await supabase
            .from('t_locacao')
            .update({ id_status: 3 }) // 3 = Cancelado
            .eq('id_locacao', rental.id_locacao);

          if (rental.id_armario) {
            await supabase
              .from('t_armario')
              .update({ id_status: 1, id_usuario: null }) // 1 = Disponível
              .eq('id_armario', rental.id_armario);
          }
        }
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Pagamento estornado com sucesso!',
      mpRefund: mpRefundData
    });
  } catch (error) {
    console.error('[Refund API Error]', error);
    return res.status(500).json({ error: error.message || 'Erro interno ao processar estorno' });
  }
}
