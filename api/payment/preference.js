import { createServerClient, authenticateUser, calculateOfficialPriceBRL } from './_pricing.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { correlationID, comment, customer, paymentMethod } = req.body || {};
  const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN;

  if (!accessToken) {
    return res.status(500).json({ error: 'MERCADO_PAGO_ACCESS_TOKEN not configured' });
  }

  if (!correlationID) {
    return res.status(400).json({ error: 'Invalid payment data' });
  }

  try {
    const supabase = createServerClient();
    const auth = await authenticateUser(supabase, req);
    if (auth.error) {
      return res.status(auth.status).json({ error: auth.error });
    }

    let valueBRL;
    try {
      valueBRL = await calculateOfficialPriceBRL(supabase, correlationID, auth.user);
    } catch (pricingErr) {
      return res.status(400).json({ error: pricingErr.message || 'Invalid payment data' });
    }

    const fullName = String(customer?.name || '').trim();
    const [firstName = '', ...surnameParts] = fullName.split(/\s+/);
    const email = String(customer?.email || '').trim().toLowerCase();
    const phoneDigits = String(customer?.phone || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    const payer = {
      ...(firstName ? { name: firstName } : {}),
      ...(surnameParts.length ? { surname: surnameParts.join(' ') } : {}),
      ...(email ? { email } : {}),
      ...(phoneDigits.length >= 10 ? {
        phone: {
          area_code: phoneDigits.slice(0, 2),
          number: phoneDigits.slice(2)
        }
      } : {})
    };
    const clientOrigin = req.body?.origin;
    const host = req.headers.host || 'camubox.com';
    const protocol = host.includes('localhost') || host.includes('127.0.0.1') ? 'http' : 'https';
    const defaultBaseUrl = `${protocol}://${host}`;
    const baseUrl = (clientOrigin && (clientOrigin.includes('camubox.com') || clientOrigin.includes('localhost') || clientOrigin.includes('127.0.0.1')))
      ? clientOrigin
      : defaultBaseUrl;
    const hasPublicWebhook = process.env.MERCADO_PAGO_WEBHOOK_URL || (!defaultBaseUrl.includes('localhost') && !defaultBaseUrl.includes('127.0.0.1'));

    // Configure exclusions based on user's selection
    const paymentMethodsConfig = {};
    if (paymentMethod === 'credit_card') {
      paymentMethodsConfig.excluded_payment_types = [
        { id: 'ticket' },
        { id: 'bank_transfer' },
        { id: 'consumer_credits' }
      ];
    } else if (paymentMethod === 'boleto') {
      paymentMethodsConfig.excluded_payment_types = [
        { id: 'credit_card' },
        { id: 'debit_card' },
        { id: 'prepaid_card' },
        { id: 'consumer_credits' },
        { id: 'bank_transfer' },
        { id: 'digital_currency' },
        { id: 'digital_wallet' }
      ];
    }

    const response = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        items: [
          {
            id: correlationID,
            title: comment || 'Pagamento Camubox',
            description: comment || 'Locação de armário Camubox',
            category_id: 'services',
            quantity: 1,
            unit_price: valueBRL,
            currency_id: 'BRL'
          }
        ],
        payer,
        external_reference: correlationID,
        metadata: {
          order_reference: correlationID,
          integration: 'camubox'
        },
        payment_methods: paymentMethodsConfig,
        back_urls: {
          success: `${baseUrl}/dashboard/checkout/payment?payment_status=success&correlationID=${correlationID}`,
          pending: `${baseUrl}/dashboard/checkout/payment?payment_status=pending&correlationID=${correlationID}`,
          failure: `${baseUrl}/dashboard/checkout/payment?payment_status=failure&correlationID=${correlationID}`
        },
        ...(baseUrl.startsWith('https') ? { auto_return: 'approved' } : {}),
        ...(hasPublicWebhook ? { notification_url: process.env.MERCADO_PAGO_WEBHOOK_URL || `${baseUrl}/api/payment/webhook` } : {})
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('Mercado Pago Preference API returned error:', data);
      return res.status(response.status).json(data);
    }

    return res.status(200).json({
      id: data.id,
      initPoint: data.init_point,
      sandboxInitPoint: data.sandbox_init_point
    });
  } catch (error) {
    console.error('Error creating Mercado Pago payment preference:', error);
    return res.status(500).json({ error: 'Failed to create payment preference via Mercado Pago' });
  }
}
