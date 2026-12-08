import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { email, token } = req.body || {};

  if (!email || !token) {
    return res.status(400).json({ error: 'Missing email or token' });
  }

  // Autenticação obrigatória: apenas o próprio usuário autenticado pode registrar seu token FCM
  const authHeader = req.headers.authorization || '';
  const authToken = authHeader.replace(/^Bearer\s+/i, '');
  if (!authToken) {
    return res.status(401).json({ error: 'Autenticação necessária' });
  }

  const { data: authData, error: authError } = await supabase.auth.getUser(authToken);
  if (authError || !authData?.user?.email) {
    return res.status(401).json({ error: 'Sessão inválida ou expirada' });
  }

  if (authData.user.email.toLowerCase() !== String(email).toLowerCase()) {
    return res.status(403).json({ error: 'Não autorizado a registrar token para outro usuário' });
  }

  try {
    // Upsert token by email
    const { data, error } = await supabase
      .from('t_fcm_tokens')
      .upsert(
        { dc_email: email, token: token },
        { onConflict: 'dc_email' }
      )
      .select();

    if (error) throw error;

    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error('[API] Error upserting FCM token:', error);
    return res.status(500).json({ error: error.message });
  }
}
