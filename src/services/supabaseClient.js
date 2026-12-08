import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Fallback to mock data if credentials are not provided
const isMockMode = !supabaseUrl || !supabaseAnonKey || supabaseUrl.includes('your-project-url');

export const supabase = isMockMode ? null : createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
        experimental: {
            passkey: true
        }
    }
});

/**
 * Service to handle data interactions with the t_* tables.
 * This abstracts the database layer and allows easy swapping between real and mock data.
 */
export const dbService = {
    // SYSTEM CONFIGURATION
    settings: {
        get: async () => {
            if (isMockMode) {
                return {
                    data: {
                        id_configuracao: 1,
                        vl_pequeno_semestral: 70,
                        vl_pequeno_anual: 100,
                        vl_grande_semestral: 100,
                        vl_grande_anual: 150,
                        vl_pequeno_mensal: 25,
                        vl_pequeno_trimestral: 45,
                        vl_grande_mensal: 35,
                        vl_grande_trimestral: 65,
                        pc_desconto_posicao_baixa: 25,
                        is_planos_curtos_habilitados: true,
                        vl_taxa_troca: 20,
                        nr_dias_aviso_vencimento: 7,
                        is_exige_vistoria: true,
                        is_permite_gratuidade: true,
                        nm_texto_contrato: 'Termos de uso padrão...',
                        nm_woovi_api_key: 'sk_mock_123',
                        nm_woovi_webhook_url: 'https://camubox.com/api/webhook',
                        dc_woovi_ambiente: 'SANDBOX',
                        mp_pix_fee: 0.99,
                        mp_boleto_fee: 3.49,
                        mp_card_vista_d0_fee: 4.98
                    },
                    error: null
                };
            }
            const res = await supabase.from('t_configuracao').select('*').eq('id_configuracao', 1).single();
            if (res.data) {
                res.data.pc_desconto_posicao_baixa = res.data.pc_desconto_posicao_baixa ?? 25;
                res.data.vl_pequeno_mensal = res.data.vl_pequeno_mensal ?? 25;
                res.data.vl_pequeno_trimestral = res.data.vl_pequeno_trimestral ?? 45;
                res.data.vl_grande_mensal = res.data.vl_grande_mensal ?? 35;
                res.data.vl_grande_trimestral = res.data.vl_grande_trimestral ?? 65;
                res.data.is_planos_curtos_habilitados = res.data.is_planos_curtos_habilitados ?? true;
            }
            return res;
        },
        update: async (settingsData) => {
            if (isMockMode) {
                console.log('Mock: Updating configuration', settingsData);
                return { data: settingsData, error: null };
            }
            return await supabase
                .from('t_configuracao')
                .update({ ...settingsData, dt_atualizacao: new Date().toISOString() })
                .eq('id_configuracao', 1);
        }
    },

    // LOBBY / LOCKERS
    // STORAGE
    storage: {
        upload: async (bucket, path, file) => {
            if (isMockMode) return { data: { path }, error: null };
            return await supabase.storage.from(bucket).upload(path, file, { 
                upsert: true,
                contentType: file.type 
            });
        },
        getPublicUrl: (bucket, path) => {
            if (isMockMode) return path;
            const { data } = supabase.storage.from(bucket).getPublicUrl(path);
            return data?.publicUrl;
        }
    },

    lockers: {
        getAll: async (includeDescriptions = false) => {
            if (isMockMode) {
                const mockLockers = [];
                // Generate 150 lockers to match the "correct values" screenshot
                // 112 em uso, 23 disponíveis, 8 vistoria, 4 manutenção, 3 gratuitos
                const statusDist = [
                    ...Array(112).fill('em-uso'),
                    ...Array(23).fill('disponivel'),
                    ...Array(8).fill('aguardando-vistoria'),
                    ...Array(4).fill('manutencao'),
                    ...Array(3).fill('gratuito')
                ];

                statusDist.forEach((status, i) => {
                    const id = i + 1;
                    mockLockers.push({
                        id_armario: id,
                        cd_armario: id.toString().padStart(3, '0'),
                        nr_armario: id,
                        id_tamanho: id % 2 === 0 ? 2 : 1, // alternate small/large
                        id_local: 1,
                        id_posicao: (id % 4) + 1,
                        dc_status: status,
                        nm_local: 'Térreo',
                        nm_tamanho: id % 2 === 0 ? 'Grande' : 'Pequeno',
                        nm_posicao: 'MÉDIO'
                    });
                });
                return { data: mockLockers, error: null };
            }
            const queries = [supabase.from('v_armario').select('*').order('cd_armario')];
            
            if (includeDescriptions) {
                queries.push(supabase.from('t_armario').select('id_armario, ds_observacao'));
            }

            const [viewRes, tableRes] = await Promise.all(queries);

            if (viewRes.error) return viewRes;

            // Merge descriptions if table fetch succeeded AND requested
            if (includeDescriptions && tableRes && !tableRes.error && tableRes.data) {
                const descMap = tableRes.data.reduce((acc, item) => {
                    acc[item.id_armario] = item.ds_observacao;
                    return acc;
                }, {});

                const mergedData = viewRes.data.map(locker => ({
                    ...locker,
                    ds_observacao: descMap[locker.id_armario] || null
                }));

                return { data: mergedData, error: null };
            } else if (includeDescriptions && tableRes && tableRes.error) {
                console.warn('[DB Warning] ds_observacao column may be missing in t_armario.', tableRes.error);
            }

            return viewRes;
        },
        getLookups: async () => {
            if (isMockMode) {
                return {
                    data: {
                        floors: { 1: 'Térreo', 2: '1º Andar', 3: 'Subsolo' },
                        sizes: { 1: 'Pequeno', 2: 'Grande' },
                        statuses: { 1: 'disponivel', 2: 'em-uso', 3: 'manutencao' },
                        positions: { 1: 'ALTO', 2: 'MÉDIO ALTO', 3: 'MÉDIO BAIXO', 4: 'BAIXO' }
                    },
                    error: null
                };
            }
            try {
                // Fetch status and attribute values
                const [statusRes, attrRes] = await Promise.all([
                    supabase.from('t_armario_status').select('id_status, nm_status'),
                    supabase.from('t_armario_atributo_valor').select('id_atributo, id_valor, nm_valor')
                ]);

                const statuses = statusRes.data?.reduce((acc, curr) => ({ ...acc, [curr.id_status]: curr.nm_status }), {}) || {};

                // Group attribute values by attribute ID (1=Local, 2=Posicao, 3=Tamanho - assuming based on common logic)
                // Let's check t_armario_atributo labels if possible, but based on t_armario columns:
                // id_local (int2), id_posicao (int2), id_tamanho (int2)
                const floors = attrRes.data?.filter(v => v.id_atributo === 4).reduce((acc, curr) => ({ ...acc, [curr.id_valor]: curr.nm_valor }), {}) || {};
                const positions = attrRes.data?.filter(v => v.id_atributo === 2).reduce((acc, curr) => ({ ...acc, [curr.id_valor]: curr.nm_valor }), {}) || {};
                const sizes = attrRes.data?.filter(v => v.id_atributo === 3).reduce((acc, curr) => ({ ...acc, [curr.id_valor]: curr.nm_valor }), {}) || {};

                return {
                    data: { floors, sizes, statuses, positions },
                    error: null
                };
            } catch (e) {
                return { data: null, error: e.message };
            }
        },
        getConfig: async () => {
            if (isMockMode) {
                return {
                    data: {
                        vl_pequeno_semestral: 50,
                        vl_pequeno_anual: 90,
                        vl_grande_semestral: 80,
                        vl_grande_anual: 150,
                        vl_pequeno_mensal: 25,
                        vl_pequeno_trimestral: 45,
                        vl_grande_mensal: 35,
                        vl_grande_trimestral: 65,
                        pc_desconto_posicao_baixa: 25,
                        is_planos_curtos_habilitados: true,
                        nm_texto_contrato: 'Termos de uso padrão...'
                    },
                    error: null
                };
            }
            const res = await supabase.from('t_configuracao').select('*').single();
            if (res.data) {
                res.data.pc_desconto_posicao_baixa = res.data.pc_desconto_posicao_baixa ?? 25;
                res.data.vl_pequeno_mensal = res.data.vl_pequeno_mensal ?? 25;
                res.data.vl_pequeno_trimestral = res.data.vl_pequeno_trimestral ?? 45;
                res.data.vl_grande_mensal = res.data.vl_grande_mensal ?? 35;
                res.data.vl_grande_trimestral = res.data.vl_grande_trimestral ?? 65;
                res.data.is_planos_curtos_habilitados = res.data.is_planos_curtos_habilitados ?? true;
            }
            return res;
        },
        updateConfig: async (updates) => {
            if (isMockMode) return { data: null, error: null };
            // Since it's a single row config, we update the first one found or use a specific ID if known
            // Usually there is only 1 row.
            return await supabase.from('t_configuracao').update(updates).neq('id_configuracao', 0); // Hack to update the only row
        },
        updateStatus: async (id, statusIdOrName, id_liga = null, description = null) => {
            if (isMockMode) {
                console.log(`Mock: Updating locker ${id} to status ${statusIdOrName} with league ${id_liga}`);
                return { data: null, error: null };
            }

            let finalStatusId = statusIdOrName;
            if (typeof statusIdOrName === 'string') {
                const normalized = statusIdOrName.toUpperCase();
                if (normalized === 'OK' || normalized === 'DISPONIVEL' || normalized === 'EM_USO' || normalized === 'GRATUITO' || normalized === 'OCUPADO') {
                    finalStatusId = 1;
                } else if (normalized === 'VISTORIA') {
                    finalStatusId = 2;
                } else if (normalized === 'MANUTENCAO') {
                    finalStatusId = 3;
                } else if (normalized === 'RESERVADO' || normalized === 'RESERVADO_FILA') {
                    finalStatusId = 5;
                } else if (normalized === 'BLOQUEADO') {
                    finalStatusId = 6;
                } else if (normalized === 'LIGA') {
                    finalStatusId = 7;
                }
            }

            const updates = { id_status: finalStatusId };
            
            // If setting to LIGA, we must (or can) provide the league ID
            // If freeing (DISPONIVEL), we clear the league ID
            if (finalStatusId === 7) {
                updates.id_liga = id_liga;
            } else if (finalStatusId === 1) {
                updates.id_liga = null;
            }

            if (description !== null) {
                updates.ds_observacao = description;
            }

            const res = await supabase.from('t_armario').update(updates).eq('id_armario', id);
            
            // Graceful handling if column is missing
            if (res.error && (res.error.code === '42703' || res.error.message?.includes('ds_observacao'))) {
                console.error('[DB ERROR] Column ds_observacao missing. Update failed.', res.error);
                throw new Error('A coluna ds_observacao não existe no banco de dados. Execute o SQL para habilitar esta função.');
            }

            return res;
        },
        getByLeague: async (leagueId) => {
            if (isMockMode) return { data: [], error: null };
            return await supabase.from('v_armario').select('*').eq('id_liga', leagueId);
        }
    },

    // LEAGUES
    leagues: {
        getAll: async () => {
            if (isMockMode) {
                return {
                    data: [
                        { id_liga: 1, nm_liga: 'Liga de Anatomia', id_presidente: 1, t_usuario: { nm_usuario: 'Thomas Ed', nr_celular: '11999999999' } },
                        { id_liga: 2, nm_liga: 'Liga de Cardiologia', id_presidente: 2, t_usuario: { nm_usuario: 'Admin CAMU', nr_celular: '11888888888' } }
                    ],
                    error: null
                };
            }
            const res = await supabase
                .from('t_liga')
                .select('*, t_usuario(nm_usuario, nr_celular)')
                .order('nm_liga');
            console.log('[DEBUG] Leagues getAll:', res);
            return res;
        },
        create: async (nm_liga, id_presidente = null, nr_telefone = null) => {
            if (isMockMode) return { data: { id_liga: Math.random() }, error: null };
            return await supabase
                .from('t_liga')
                .insert([{ nm_liga, id_presidente, nr_telefone }])
                .select();
        },
        update: async (id_liga, updates) => {
            if (isMockMode) return { data: null, error: null };
            return await supabase
                .from('t_liga')
                .update(updates)
                .eq('id_liga', id_liga);
        },
        delete: async (id_liga) => {
            if (isMockMode) return { data: null, error: null };
            // Note: DB should probably restrict deletion if lockers are assigned
            return await supabase
                .from('t_liga')
                .delete()
                .eq('id_liga', id_liga);
        },
        getByPresident: async (userId) => {
            if (isMockMode) return { data: [], error: null };
            return await supabase
                .from('t_liga')
                .select('*')
                .eq('id_presidente', userId);
        }
    },

    // STUDENTS / ENTITIES
    students: {
        search: async (term) => {
            if (isMockMode) return { data: [], error: null };
            return await supabase
                .from('t_usuario')
                .select('*')
                .or(`nm_usuario.ilike.%${term}%`);
        },
        getByRA: async (ra) => {
            if (isMockMode) return { data: null, error: null };
            return await supabase
                .from('t_usuario')
                .select('*')
                .eq('nm_ra', ra)
                .maybeSingle();
        },
        getById: async (id) => {
            if (isMockMode) return { data: null, error: null };
            return await supabase
                .from('t_usuario')
                .select('*')
                .eq('id_usuario', id)
                .maybeSingle();
        }
    },
    users: {
        getByEmail: async (email) => {
            if (isMockMode) return { data: { id_usuario: 1, nm_usuario: 'Thomas Mock', dc_email: email }, error: null };
            return await supabase.from('t_usuario').select('*').eq('dc_email', email).maybeSingle();
        },
        getByPhone: async (phone) => {
            if (isMockMode) return { data: { id_usuario: 1, nm_usuario: 'Thomas Mock', nr_celular: phone }, error: null };
            const cleanPhone = phone.replace(/\D/g, '');
            return await supabase.from('t_usuario').select('*').eq('nr_celular', cleanPhone).maybeSingle();
        },
        getAll: async () => {
            if (isMockMode) return { data: [], error: null };
            return await supabase.from('t_usuario').select('id_usuario, nm_usuario, dc_email, nr_celular, is_adm');
        },
        getAdmins: async () => {
            if (isMockMode) {
                return {
                    data: [
                        { nm_usuario: 'Thomas Ed', dc_email: 'thomas@example.com', role: 'Super Admin', id_usuario: 1 },
                        { nm_usuario: 'Admin CAMU', dc_email: 'admin@camubox.com', role: 'Admin', id_usuario: 2 }
                    ],
                    error: null
                };
            }
            return await supabase
                .from('t_usuario')
                .select('id_usuario, nm_usuario, dc_email, is_adm')
                .eq('is_adm', true);
        },
        getById: async (id) => {
            if (isMockMode) return { data: null, error: null };
            return await supabase
                .from('t_usuario')
                .select('*')
                .eq('id_usuario', id)
                .maybeSingle();
        },
        create: async (userData) => {
            if (isMockMode) return { data: { id_usuario: 'mock-id', ...userData }, error: null };
            // Ensure is_adm is false by default if not specified
            const dataToInsert = { ...userData, is_adm: userData.is_adm || false };
            return await supabase
                .from('t_usuario')
                .insert([dataToInsert])
                .select()
                .maybeSingle();
        },
        updateEmail: async (id, email) => {
            if (isMockMode) return { data: null, error: null };
            return await supabase
                .from('t_usuario')
                .update({ dc_email: email })
                .eq('id_usuario', id);
        },
        updateAdminStatus: async (email, isAdmin) => {
            if (isMockMode) {
                console.log(`Mock: Setting admin status of ${email} to ${isAdmin}`);
                return { data: null, error: null };
            }
            return await supabase
                .from('t_usuario')
                .update({ is_adm: isAdmin })
                .eq('dc_email', email);
        }
    },
    fcmTokens: {
        upsert: async (email, token) => {
            if (isMockMode) {
                console.log('Mock: Upserting FCM token', { email, token });
                return { data: null, error: null };
            }

            // In local development, /api routes usually don't exist unless using 'vercel dev'
            // To allow testing on localhost, we attempt to upsert directly via client-side Supabase.
            if (window.location.hostname === 'localhost') {
                console.log('[FCM Setup] Localhost detected. Attempting direct Supabase upsert...');
                try {
                    const { data, error } = await supabase
                        .from('t_fcm_tokens')
                        .upsert(
                            { dc_email: email, token: token },
                            { onConflict: 'dc_email' }
                        )
                        .select();
                    
                    if (error) throw error;
                    console.log('[FCM Setup] Direct client-side upsert successful:', data);
                    return { data, error: null };
                } catch (dbErr) {
                    console.warn('[FCM Setup] Direct client-side upsert failed (checking backend/RLS):', dbErr);
                    // Fallback to normal mock behavior so local development isn't blocked by RLS policies
                    return { data: null, error: dbErr };
                }
            }

            try {
                const { data: sessionData } = await supabase.auth.getSession();
                const accessToken = sessionData?.session?.access_token;
                if (!accessToken) {
                    return { data: null, error: null };
                }

                const response = await fetch('/api/fcm/upsert-token', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${accessToken}`
                    },
                    body: JSON.stringify({ email, token })
                });
                
                // Check if response is JSON (avoid SyntaxError on 404/500 HTML responses)
                const contentType = response.headers.get('content-type');
                if (!contentType || !contentType.includes('application/json')) {
                    const _text = await response.text();
                    throw new Error(`Server returned non-JSON response: ${response.status}`);
                }

                const result = await response.json();
                if (!response.ok) throw new Error(result.error || 'Erro ao sincronizar token');
                return { data: result.data, error: null };
            } catch (err) {
                console.error('[FCM CLIENT ERROR]', err);
                return { data: null, error: err };
            }
        }
    },

    // RENTALS
    rentals: {
        create: async (rentalData) => {
            if (isMockMode) {
                console.log('Mock: Creating rental', rentalData);
                return { data: { id_locacao: 'mock-id' }, error: null };
            }
            return await supabase.from('t_locacao').insert([rentalData]).select();
        },
        getByUser: async (userId) => {
            if (isMockMode) return { data: [], error: null };

            // 1. Get rentals from t_locacao
            const { data: rentals, error: rentalError } = await supabase
                .from('t_locacao')
                .select('*')
                .eq('id_usuario', userId)
                .order('dt_termino', { ascending: false });

            if (rentalError) return { data: null, error: rentalError };
            if (!rentals || rentals.length === 0) return { data: [], error: null };

            // 2. Get locker details from v_armario for these rentals
            const lockerIds = [...new Set(rentals.map(r => r.id_armario))].filter(Boolean);
            const { data: lockers } = lockerIds.length > 0
                ? await supabase.from('v_armario').select('*').in('id_armario', lockerIds)
                : { data: [] };

            // 3. Manual Join
            const combined = rentals.map(r => {
                const locker = lockers?.find(l => l.id_armario === r.id_armario);
                return {
                    ...r,
                    nr_armario: locker?.cd_armario,
                    cd_armario: locker?.cd_armario,
                    dc_andar: locker?.nm_local,
                    nm_posicao: locker?.nm_posicao,
                    dc_tamanho: locker?.nm_tamanho,
                    // Map numeric status for consistency
                    id_status_locacao: r.id_status
                };
            });

            return { data: combined, error: null };
        },
        getActiveByLocker: async (lockerId) => {
            if (isMockMode) return { data: null, error: null };
            return await supabase
                .from('t_locacao')
                .select('*, t_usuario(*)')
                .eq('id_armario', lockerId)
                .maybeSingle();
        },
        getHistoryByLockers: async (lockerIds) => {
            if (isMockMode) return { data: [], error: null };
            const cleanIds = (lockerIds || []).filter(Boolean);
            if (cleanIds.length === 0) return { data: [], error: null };
            return await supabase
                .from('t_locacao')
                .select('*')
                .in('id_armario', cleanIds)
                .order('dt_termino', { ascending: false });
        },
        getAll: async () => {
            if (isMockMode) {
                return {
                    data: [
                        {
                            id_locacao: '1',
                            dc_status_locacao: 'ATIVA',
                            dc_status_pagamento: 'PAGO',
                            dc_tipo_contrato: 'Anual',
                            dt_inicio: '2024-01-15',
                            dt_vencimento: '2025-01-15',
                            nr_armario: 101,
                            cd_armario: '101',
                            dc_tamanho: 'GRANDE',
                            dc_andar: 'Térreo',
                            nm_aluno: 'Thomas Ed',
                            nm_ra: '123456'
                        },
                        {
                            id_locacao: '2',
                            dc_status_locacao: 'VENCIDA',
                            dc_status_pagamento: 'PENDENTE',
                            dc_tipo_contrato: 'Semestral',
                            dt_inicio: '2023-07-20',
                            dt_vencimento: '2024-01-20',
                            nr_armario: 102,
                            cd_armario: '102',
                            dc_tamanho: 'PEQUENO',
                            dc_andar: 'Térreo',
                            nm_aluno: 'Maria Silva',
                            nm_ra: '654321'
                        }
                    ], error: null
                };
            }

            // 1. Fetch all rentals
            const { data: rentals, error: rentalError } = await supabase
                .from('t_locacao')
                .select('*')
                .order('dt_termino', { ascending: true });

            if (rentalError) return { data: null, error: rentalError };

            // 2. Fetch all lockers (or just those in rentals)
            const { data: lockers } = await supabase
                .from('v_armario')
                .select('*');

            // 3. Fetch all users (the students)
            const { data: users } = await supabase
                .from('t_usuario')
                .select('id_usuario, nm_usuario, dc_email, nr_celular');

            // 4. Combine/Join
            const combined = (rentals || []).map(r => {
                const locker = lockers?.find(l => l.id_armario === r.id_armario);
                const user = users?.find(u => u.id_usuario === r.id_usuario);
                const rentalStatusNames = {
                    1: 'ATIVA',
                    2: 'VENCIDA',
                    3: 'CANCELADA',
                    4: 'ENCERRADA',
                    5: 'AGUARDANDO_PAGAMENTO'
                };

                return {
                    ...r,
                    id_locacao: r.id_locacao,
                    id_usuario: r.id_usuario,
                    dc_andar: locker?.nm_local,
                    nr_armario: locker?.cd_armario,
                    cd_armario: locker?.cd_armario,
                    nm_aluno: user?.nm_usuario,
                    dc_email_aluno: user?.dc_email,
                    nr_celular_aluno: user?.nr_celular,
                    dt_vencimento: r.dt_termino,
                    dc_status_locacao: (r.dc_status_locacao || rentalStatusNames[r.id_status] || 'ENCERRADA').toUpperCase(),
                    dc_tipo_contrato: (function() {
                        if (r.dt_inicio && r.dt_termino) {
                            const [sy, sm, sd] = r.dt_inicio.split('-').map(Number);
                            const [ty, tm, td] = r.dt_termino.split('-').map(Number);
                            const start = new Date(sy, sm - 1, sd);
                            const end = new Date(ty, tm - 1, td);
                            const diffDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
                            if (diffDays > 300) return 'ANUAL';
                            if (diffDays > 120) return 'SEMESTRAL';
                        }
                        return r.dc_tipo_contrato || (r.id_tipo === 3 ? 'MENSAL' : r.id_tipo === 4 ? 'TRIMESTRAL' : r.id_tipo === 1 ? 'SEMESTRAL' : r.id_tipo === 2 ? 'ANUAL' : 'GRATUIDADE');
                    })().toUpperCase(),
                    dc_tamanho: (locker?.nm_tamanho || locker?.dc_tamanho || 'PEQUENO').toUpperCase(),
                    dc_status_pagamento: 'PAGO' // Mapping for AdminContracts logic
                };
            });

            return { data: combined, error: null };
        },
        terminate: async (rentalId, lockerId) => {
            if (isMockMode) {
                console.log(`Mock: Terminating rental ${rentalId} and freeing locker ${lockerId}`);
                return { data: null, error: null };
            }
            
            // 1. Terminate rental (Status 4 = ENCERRADA)
            const { error: rentalError } = await supabase
                .from('t_locacao')
                .update({ id_status: 4 })
                .eq('id_locacao', rentalId);
            
            if (rentalError) return { error: rentalError };

            // 2. Set locker to inspection status (Usually ID 4 or the one for "Aguardando Vistoria")
            // We'll use the name-based update if possible or assume a standard ID
            // Since we don't have all IDs, we update the status field if it exists or use the known updateStatus
            await dbService.lockers.updateStatus(lockerId, 2); // 2 = Vistoria

            return { data: null, error: null };
        },
        updateLocker: async (rentalId, oldLockerId, newLockerId) => {
            if (isMockMode) {
                console.log(`Mock: Swapping locker ${oldLockerId} to ${newLockerId} for rental ${rentalId}`);
                return { data: null, error: null };
            }

            // The database function locks both lockers, validates availability,
            // writes an ENCERRADA history row (status 4), and only sends the old
            // locker to inspection when no other active rental still references it.
            const { data, error } = await supabase.rpc('move_rental_safely', {
                p_rental_id: Number(rentalId),
                p_old_locker_id: Number(oldLockerId),
                p_new_locker_id: Number(newLockerId)
            });

            return { data, error };
        },
        updatePassword: async (rentalId, newPassword, lockerNumber = null) => {
            if (isMockMode) {
                console.log(`Mock: Updating password for rental ${rentalId} to ${newPassword}`);
                return { data: null, error: null };
            }

            // 1. Update password
            const { data, error } = await supabase
                .from('t_locacao')
                .update({ cd_senha: newPassword })
                .eq('id_locacao', rentalId)
                .select('id_usuario, id_armario')
                .single();
            
            if (error) return { error };

            // 2. Trigger notification
            if (data) {
                let lockerFriendlyNumber = lockerNumber;
                
                // Se não foi passado o número amigável, tenta descobrir
                if (!lockerFriendlyNumber) {
                    try {
                        const lockerIdNum = Number(data.id_armario);
                        const { data: lockerData } = await supabase
                            .from('t_armario')
                            .select('cd_armario')
                            .eq('id_armario', lockerIdNum)
                            .maybeSingle();

                        if (lockerData) {
                            const rawNum = lockerData.cd_armario || data.id_armario;
                            lockerFriendlyNumber = rawNum.toString().padStart(3, '0');
                        } else {
                            lockerFriendlyNumber = data.id_armario.toString().padStart(3, '0');
                        }
                    } catch {
                        lockerFriendlyNumber = data.id_armario;
                    }
                }

                await supabase.from('t_notificacao').insert([{
                    id_usuario: data.id_usuario,
                    dc_titulo: 'Senha Alterada 🔐',
                    dc_mensagem: `A senha do seu armário #${lockerFriendlyNumber} foi alterada para: ${newPassword}.`,
                    tp_entidade: 'armario',
                    id_entidade: data.id_armario
                }]);
            }

            return { data, error: null };
        },

        /**
         * Busca locações do usuário que expiraram naturalmente (id_status = 1, mas dt_termino < hoje)
         * e ainda estão dentro do prazo de carência de 15 dias para renovação prioritária.
         * O armário permanece bloqueado (Em Uso) durante todo o período de carência.
         * Após 15 dias sem renovação, o pg_cron encerra o contrato e manda o armário para Vistoria.
         */
        getRenewableByUser: async (userId) => {
            if (isMockMode) return { data: [], error: null };

            const today = new Date();
            const todayStr = today.toISOString().split('T')[0];

            const cutoff = new Date();
            cutoff.setDate(cutoff.getDate() - 15);
            const cutoffStr = cutoff.toISOString().split('T')[0];

            // Garante que userId é número (pode vir como string do auth)
            const numericUserId = parseInt(userId, 10);

            // Locações com id_status = 1 (ATIVA) mas cujo dt_termino já passou
            // O banco é corrigido diariamente pelo pg_cron para manter consistência:
            //   - Dentro dos 15 dias: id_status = 1 (armário bloqueado)
            //   - Após 15 dias: id_status = 2 + armário → Vistoria
            const { data: rentals, error } = await supabase
                .from('t_locacao')
                .select('*')
                .eq('id_usuario', numericUserId)
                .eq('id_status', 1)
                .lte('dt_termino', todayStr)
                .gte('dt_termino', cutoffStr)
                .order('dt_termino', { ascending: false });

            if (error) return { data: null, error };
            if (!rentals?.length) return { data: [], error: null };

            // Join com v_armario para pegar detalhes do armário
            const lockerIds = [...new Set(rentals.map(r => r.id_armario))].filter(Boolean);
            const { data: lockers } = lockerIds.length > 0
                ? await supabase.from('v_armario').select('*').in('id_armario', lockerIds)
                : { data: [] };

            // Join com t_configuracao para pegar preços
            const { data: config } = await supabase
                .from('t_configuracao')
                .select('*')
                .single();

            const combined = rentals.map(r => {
                const locker = lockers?.find(l => l.id_armario === r.id_armario);
                const termino = new Date(r.dt_termino + 'T00:00:00');
                const graceEnd = new Date(termino);
                graceEnd.setDate(graceEnd.getDate() + 15);
                const daysLeft = Math.ceil((graceEnd - today) / (1000 * 60 * 60 * 24));

                const isLarge = (locker?.nm_tamanho || '').toLowerCase() === 'grande';
                const priceSem = isLarge ? (config?.vl_grande_semestral ?? 80) : (config?.vl_pequeno_semestral ?? 50);
                const priceAnn = isLarge ? (config?.vl_grande_anual ?? 150) : (config?.vl_pequeno_anual ?? 90);

                return {
                    id: r.id_locacao,
                    id_armario: r.id_armario,
                    lockerNumber: (locker?.cd_armario || '---').toString().padStart(3, '0'),
                    floor: locker?.nm_local || 'N/A',
                    size: locker?.nm_tamanho || 'Pequeno',
                    position: locker?.nm_posicao || 'MÉDIO',
                    dbId: r.id_armario,
                    priceSem,
                    priceAnn,
                    graceDeadline: graceEnd,
                    graceDaysLeft: Math.max(0, daysLeft),
                    expiredOn: termino.toLocaleDateString('pt-BR'),
                    password: r.cd_senha || '',
                    previousContractId: r.id_locacao
                };
            });

            return { data: combined, error: null };
        }
    },

    // NOTIFICATIONS
    notifications: {
        getByUser: async (userId, userUid) => {
            if (isMockMode) {
                return {
                    data: [
                        { id_notificacao: 1, id_usuario: userId || userUid, dc_titulo: 'Bem-vindo!', dc_mensagem: 'Bem-vindo ao CAMUBOX!', is_lida: false, dt_criacao: new Date().toISOString() }
                    ],
                    error: null
                };
            }

            // Build query
            let query = supabase.from('t_notificacao').select('*');
            
            // If the column id_usuario is integer in DB, only query if userId is numeric to avoid 400 error
            const isNumericId = (id) => !isNaN(parseInt(id)) && /^\d+$/.test(id.toString());

            if (userId && isNumericId(userId)) {
                query = query.eq('id_usuario', parseInt(userId));
            } else if (userUid) {
                // If id_usuario_auth column exists, use it, otherwise don't filter or use correctly
                // For now, if we only have UUID and id_usuario is int, we can't find it by UUID unless we use id_usuario_auth
                query = query.eq('id_usuario', userUid);
            } else {
                return { data: [], error: null };
            }

            return await query.order('dt_criacao', { ascending: false });
        },
        markAsRead: async (notificationId) => {
            if (isMockMode) return { data: null, error: null };
            return await supabase
                .from('t_notificacao')
                .update({ is_lida: true })
                .eq('id_notificacao', notificationId);
        },
        delete: async (notificationId) => {
            if (isMockMode) return { data: null, error: null };
            return await supabase
                .from('t_notificacao')
                .delete()
                .eq('id_notificacao', notificationId);
        }
    },
    
    // WAITING LIST
    waitingList: {
        join: async (lockerId, userId) => {
            if (isMockMode) {
                console.log(`Mock: Joining waiting list for locker ${lockerId}`);
                return { data: { id_fila: 'mock-id' }, error: null };
            }
            return await supabase
                .from('t_fila_espera')
                .insert([{ id_armario: lockerId, id_usuario: userId, id_status: 1 }])
                .select();
        },
        leave: async (lockerId, userId) => {
            if (isMockMode) return { data: null, error: null };
            return await supabase
                .from('t_fila_espera')
                .delete()
                .eq('id_armario', lockerId)
                .eq('id_usuario', userId)
                .eq('id_status', 1); // Only leave if still waiting
        },
        getStatus: async (lockerId, userId) => {
            if (isMockMode) return { data: null, error: null };
            return await supabase
                .from('t_fila_espera')
                .select('*')
                .eq('id_armario', lockerId)
                .eq('id_usuario', userId)
                .order('dt_entrada', { ascending: false })
                .limit(1)
                .maybeSingle();
        },
        complete: async (lockerId, userId) => {
            if (isMockMode) return { data: null, error: null };
            return await supabase
                .from('t_fila_espera')
                .update({ id_status: 3 }) // 3: CONCLUIDO
                .eq('id_armario', lockerId)
                .eq('id_usuario', userId)
                .eq('id_status', 2); // Only if it was reserved
        },
        getAllActiveReservations: async () => {
            return await supabase
                .from('t_fila_espera')
                .select('*, t_usuario(nm_usuario)')
                .eq('id_status', 2); // 2 = RESERVADO
        },
        getByUser: async (userId) => {
            return await supabase
                .from('t_fila_espera')
                .select('*')
                .eq('id_usuario', userId)
                .in('id_status', [1, 2]); // 1: AGUARDANDO, 2: RESERVADO
        }
    },

    // COUPONS
    coupons: {
        getAll: async () => {
            if (isMockMode) {
                return {
                    data: [
                        { id_cupom: 1, cd_codigo: 'CALOURO15', ds_descricao: 'Boas-vindas calouros', tp_desconto: 'PORCENTAGEM', vl_desconto: 15, dt_validade: null, nr_limite_usos: 50, nr_usos_atuais: 12, is_ativo: true, dt_criacao: new Date().toISOString() },
                        { id_cupom: 2, cd_codigo: 'CAMUBOX10', ds_descricao: 'Desconto institucional', tp_desconto: 'VALOR_FIXO', vl_desconto: 10, dt_validade: null, nr_limite_usos: 100, nr_usos_atuais: 45, is_ativo: true, dt_criacao: new Date().toISOString() }
                    ],
                    error: null
                };
            }
            return await supabase
                .from('t_cupom')
                .select('*')
                .order('dt_criacao', { ascending: false });
        },
        create: async (couponData) => {
            if (isMockMode) {
                return { data: { id_cupom: Date.now(), ...couponData, nr_usos_atuais: 0 }, error: null };
            }
            return await supabase
                .from('t_cupom')
                .insert([couponData])
                .select()
                .single();
        },
        update: async (id, updates) => {
            if (isMockMode) return { data: null, error: null };
            return await supabase
                .from('t_cupom')
                .update(updates)
                .eq('id_cupom', id);
        },
        delete: async (id) => {
            if (isMockMode) return { data: null, error: null };
            return await supabase
                .from('t_cupom')
                .delete()
                .eq('id_cupom', id);
        },
        validate: async (code, currentPrice) => {
            if (!code || !code.trim()) {
                return { valid: false, message: 'Digite um código de cupom.' };
            }
            const cleanCode = code.trim().toUpperCase();

            let coupon = null;
            if (isMockMode) {
                if (cleanCode === 'CALOURO15') {
                    coupon = { id_cupom: 1, cd_codigo: 'CALOURO15', tp_desconto: 'PORCENTAGEM', vl_desconto: 15, is_ativo: true };
                } else if (cleanCode === 'CAMUBOX10') {
                    coupon = { id_cupom: 2, cd_codigo: 'CAMUBOX10', tp_desconto: 'VALOR_FIXO', vl_desconto: 10, is_ativo: true };
                } else {
                    return { valid: false, message: 'Cupom inválido ou não encontrado.' };
                }
            } else {
                const { data, error } = await supabase
                    .from('t_cupom')
                    .select('*')
                    .ilike('cd_codigo', cleanCode)
                    .maybeSingle();

                if (error || !data) {
                    return { valid: false, message: 'Cupom não encontrado.' };
                }
                coupon = data;
            }

            if (!coupon.is_ativo) {
                return { valid: false, message: 'Este cupom está desativado.' };
            }

            if (coupon.dt_validade) {
                const expiry = new Date(coupon.dt_validade);
                if (expiry < new Date()) {
                    return { valid: false, message: 'Este cupom já expirou.' };
                }
            }

            if (coupon.nr_limite_usos && coupon.nr_usos_atuais >= coupon.nr_limite_usos) {
                return { valid: false, message: 'Este cupom atingiu o limite máximo de utilizações.' };
            }

            if (cleanCode === 'HOMOLOG1REAL') {
                const targetPrice = 1.00;
                const discountAmount = Math.round(Math.max(0, currentPrice - targetPrice) * 100) / 100;
                const finalPrice = Math.max(0.01, targetPrice);
                return {
                    valid: true,
                    coupon: {
                        ...coupon,
                        cd_codigo: 'HOMOLOG1REAL',
                        tp_desconto: 'VALOR_FIXO',
                        vl_desconto: discountAmount
                    },
                    discountAmount,
                    finalPrice,
                    message: 'Cupom de homologação aplicado! Total a pagar: R$ 1,00'
                };
            }

            let discountAmount = 0;
            if (coupon.tp_desconto === 'PORCENTAGEM') {
                discountAmount = (currentPrice * Number(coupon.vl_desconto)) / 100;
            } else if (coupon.tp_desconto === 'PRECO_FIXO') {
                const targetPrice = Number(coupon.vl_desconto);
                discountAmount = Math.max(0, currentPrice - targetPrice);
            } else {
                discountAmount = Math.min(currentPrice, Number(coupon.vl_desconto));
            }

            discountAmount = Math.round(discountAmount * 100) / 100;
            const finalPrice = Math.max(0, currentPrice - discountAmount);

            return {
                valid: true,
                coupon,
                discountAmount,
                finalPrice,
                message: `Cupom aplicado! Desconto de ${coupon.tp_desconto === 'PORCENTAGEM' ? `${coupon.vl_desconto}%` : `R$ ${Number(coupon.vl_desconto).toFixed(2)}`}`
            };
        },
        incrementUsage: async (id_cupom) => {
            if (isMockMode || !id_cupom) return { error: null };
            try {
                const rpcRes = await supabase.rpc('increment_coupon_usage', { p_id_cupom: id_cupom });
                if (!rpcRes.error) return rpcRes;
            } catch {
                // Ignore and fallback
            }
            const { data } = await supabase.from('t_cupom').select('nr_usos_atuais').eq('id_cupom', id_cupom).single();
            return await supabase.from('t_cupom').update({ nr_usos_atuais: (data?.nr_usos_atuais || 0) + 1 }).eq('id_cupom', id_cupom);
        }
    }
};

/**
 * Service to handle authentication using Supabase Auth.
 */
export const authService = {
    loginWithGoogleToken: async (token) => {
        if (isMockMode) {
            console.log('Mock: Login with Google Token');
            return { data: { user: { id: 'mock', email: 'mock@example.com' } }, error: null };
        }

        try {
            // Em desenvolvimento, o Vite não serve a pasta /api.
            // Redirecionamos para o domínio de produção para o teste funcionar.
            const baseUrl = import.meta.env.DEV ? 'https://camubox.com' : '';
            
            const response = await fetch(`${baseUrl}/api/auth/google`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id_token: token })
            });

            const result = await response.json();

            if (!response.ok) {
                console.error('[AUTH API DETAILS]', result.details || 'No details provided');
                return { data: null, error: result.error || 'Erro na autenticação customizada' };
            }

            // Simulamos o formato do Supabase para manter compatibilidade
            return { data: { user: result.user }, error: null };
        } catch (err) {
            return { data: null, error: err.message };
        }
    },
    loginWithGoogle: async () => {
        if (isMockMode) {
            console.log('Mock: Login with Google');
            return { data: null, error: 'Sign in not available in mock mode' };
        }
        
        // Use the current origin for dynamic redirects (Vercel, custom domain, localhost, etc.)
        const redirectTo = window.location.origin;

        return await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
                redirectTo: redirectTo
            }
        });
    },
    loginWithApple: async () => {
        if (isMockMode) {
            console.log('Mock: Login with Apple');
            return { data: null, error: 'Sign in not available in mock mode' };
        }

        // Use the current origin for dynamic redirects (Vercel, custom domain, localhost, etc.)
        const redirectTo = window.location.origin;

        return await supabase.auth.signInWithOAuth({
            provider: 'apple',
            options: {
                redirectTo: redirectTo
            }
        });
    },
    loginWithMicrosoft: async () => {
        if (isMockMode) {
            console.log('Mock: Login with Microsoft');
            return { data: null, error: 'Sign in not available in mock mode' };
        }

        const redirectTo = window.location.origin;

        return await supabase.auth.signInWithOAuth({
            provider: 'azure',
            options: {
                redirectTo: redirectTo,
                scopes: 'email'
            }
        });
    },
    signOut: async () => {
        if (isMockMode) {
            console.log('Mock: Sign out');
            return { error: null };
        }
        return await supabase.auth.signOut();
    },
    getCurrentUser: async () => {
        if (isMockMode) return { data: { user: null }, error: null };
        return await supabase.auth.getUser();
    },
    getSession: async () => {
        if (isMockMode) return { data: { session: null }, error: null };
        return await supabase.auth.getSession();
    }
};
