-- ==============================================================================
-- MIGRAÇÃO DE SEGURANÇA RLS, ÍNDICES DE PERFORMANCE E REGRAS DE CONCORRÊNCIA
-- Data: 2026-11-11
-- ==============================================================================

-- 1. FUNÇÃO AUXILIAR SEM RECURSÃO PARA VALIDAR ADMIN + RLS NAS TABELAS CENTRAIS
CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.t_usuario
    WHERE LOWER(dc_email) = LOWER(auth.jwt() ->> 'email')
      AND is_adm = TRUE
  );
$$;

REVOKE ALL ON FUNCTION public.is_current_user_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO authenticated, service_role;

ALTER TABLE IF EXISTS public.t_usuario ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.t_locacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.t_configuracao ENABLE ROW LEVEL SECURITY;

-- Políticas para t_usuario
DROP POLICY IF EXISTS "Usuários autenticados podem ver seu próprio perfil" ON public.t_usuario;
CREATE POLICY "Usuários autenticados podem ver seu próprio perfil"
  ON public.t_usuario FOR SELECT
  USING (
    LOWER(dc_email) = LOWER(auth.jwt() ->> 'email')
    OR public.is_current_user_admin()
  );

DROP POLICY IF EXISTS "Usuários podem cadastrar seu próprio perfil" ON public.t_usuario;
CREATE POLICY "Usuários podem cadastrar seu próprio perfil"
  ON public.t_usuario FOR INSERT
  WITH CHECK (
    (LOWER(dc_email) = LOWER(auth.jwt() ->> 'email') AND is_adm IS NOT TRUE)
    OR public.is_current_user_admin()
  );

DROP POLICY IF EXISTS "Usuários podem atualizar seus dados básicos (sem mudar admin)" ON public.t_usuario;
CREATE POLICY "Usuários podem atualizar seus dados básicos (sem mudar admin)"
  ON public.t_usuario FOR UPDATE
  USING (
    LOWER(dc_email) = LOWER(auth.jwt() ->> 'email')
    OR public.is_current_user_admin()
  )
  WITH CHECK (
    -- Aluno comum não pode se auto-promover para administrador nem trocar para e-mail alheio
    (LOWER(dc_email) = LOWER(auth.jwt() ->> 'email') AND is_adm IS NOT TRUE)
    OR public.is_current_user_admin()
  );

-- Políticas para t_locacao
DROP POLICY IF EXISTS "Alunos só visualizam seus próprios contratos" ON public.t_locacao;
CREATE POLICY "Alunos só visualizam seus próprios contratos"
  ON public.t_locacao FOR SELECT
  USING (
    id_usuario IN (
      SELECT id_usuario FROM public.t_usuario
      WHERE LOWER(dc_email) = LOWER(auth.jwt() ->> 'email')
    )
    OR public.is_current_user_admin()
  );

DROP POLICY IF EXISTS "Alunos podem criar suas próprias reservas/locações" ON public.t_locacao;
CREATE POLICY "Alunos podem criar suas próprias reservas/locações"
  ON public.t_locacao FOR INSERT
  WITH CHECK (
    id_usuario IN (
      SELECT id_usuario FROM public.t_usuario
      WHERE LOWER(dc_email) = LOWER(auth.jwt() ->> 'email')
    )
    OR public.is_current_user_admin()
  );

DROP POLICY IF EXISTS "Alunos podem atualizar suas próprias locações e admins gerenciam todas" ON public.t_locacao;
CREATE POLICY "Alunos podem atualizar suas próprias locações e admins gerenciam todas"
  ON public.t_locacao FOR UPDATE
  USING (
    id_usuario IN (
      SELECT id_usuario FROM public.t_usuario
      WHERE LOWER(dc_email) = LOWER(auth.jwt() ->> 'email')
    )
    OR public.is_current_user_admin()
  )
  WITH CHECK (
    id_usuario IN (
      SELECT id_usuario FROM public.t_usuario
      WHERE LOWER(dc_email) = LOWER(auth.jwt() ->> 'email')
    )
    OR public.is_current_user_admin()
  );

DROP POLICY IF EXISTS "Apenas admins podem excluir locações" ON public.t_locacao;
CREATE POLICY "Apenas admins podem excluir locações"
  ON public.t_locacao FOR DELETE
  USING (public.is_current_user_admin());

-- Políticas para t_configuracao
DROP POLICY IF EXISTS "Leitura pública de configurações de preços e regras" ON public.t_configuracao;
CREATE POLICY "Leitura pública de configurações de preços e regras"
  ON public.t_configuracao FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "Apenas admins podem alterar configurações" ON public.t_configuracao;
CREATE POLICY "Apenas admins podem alterar configurações"
  ON public.t_configuracao FOR ALL
  USING (public.is_current_user_admin())
  WITH CHECK (public.is_current_user_admin());

-- 2. BLINDAGEM DA FUNÇÃO ATÔMICA DE CUPONS COM VALIDAÇÃO DE TETO E SEARCH_PATH
DROP FUNCTION IF EXISTS public.increment_coupon_usage(INTEGER);
CREATE OR REPLACE FUNCTION public.increment_coupon_usage(p_id_cupom INTEGER)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_affected INT;
BEGIN
    UPDATE t_cupom
    SET nr_usos_atuais = COALESCE(nr_usos_atuais, 0) + 1
    WHERE id_cupom = p_id_cupom
      AND is_ativo = TRUE
      AND (dt_validade IS NULL OR dt_validade > NOW())
      AND (nr_limite_usos IS NULL OR COALESCE(nr_usos_atuais, 0) < nr_limite_usos);
    
    GET DIAGNOSTICS v_affected = ROW_COUNT;
    RETURN (v_affected > 0);
END;
$$;

-- Restringir permissão de execução: anônimos não podem gastar cupons
REVOKE ALL ON FUNCTION public.increment_coupon_usage(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_coupon_usage(INTEGER) TO authenticated, service_role;

-- 3. ÍNDICES DE ALTO IMPACTO PARA PERFORMANCE E CONCORRÊNCIA
CREATE INDEX IF NOT EXISTS idx_t_transacao_correlation_id 
  ON public.t_transacao(dc_correlation_id);

CREATE INDEX IF NOT EXISTS idx_t_locacao_usuario_status 
  ON public.t_locacao(id_usuario, id_status);

CREATE INDEX IF NOT EXISTS idx_t_fila_espera_proc 
  ON public.t_fila_espera(id_armario, id_status, dt_entrada ASC);

CREATE INDEX IF NOT EXISTS idx_t_notificacao_user_data 
  ON public.t_notificacao(id_usuario, dt_criacao DESC);

-- 4. ATUALIZAR VIEW v_armario PARA MAPEAMENTO CORRETO DE STATUS 6 (BLOQUEADO) E 7 (LIGA)
CREATE OR REPLACE VIEW public.v_armario AS
SELECT
    a.id_armario,
    a.cd_armario,
    a.id_local,
    al.nm_valor AS nm_local,
    at.nm_valor AS nm_tamanho,
    ap.nm_valor AS nm_posicao,
    a.id_status,
    s.nm_status AS dc_status,
    a.id_liga,
    liga.nm_liga,
    l.id_usuario,
    l.dt_termino,
    l.id_tipo,
    l.id_status AS status_locacao,
    CASE
        WHEN a.id_status = 5 THEN 'Reservado'::text
        WHEN a.id_status = 2 THEN 'Vistoria'::text
        WHEN a.id_status = 3 THEN 'Manutenção'::text
        WHEN a.id_status = 6 THEN 'Bloqueado'::text
        WHEN a.id_status = 7 THEN 'Liga'::text
        WHEN l.id_usuario IS NOT NULL AND l.id_status = 1 THEN 'Ocupado'::text
        ELSE 'Disponível'::text
    END AS situacao
FROM public.t_armario a
LEFT JOIN public.t_armario_status s ON a.id_status = s.id_status
LEFT JOIN public.t_liga liga ON a.id_liga = liga.id_liga
LEFT JOIN public.t_armario_atributo_valor al ON a.id_local = al.id_valor AND al.id_atributo = 4
LEFT JOIN public.t_armario_atributo_valor at ON a.id_tamanho = at.id_valor AND at.id_atributo = 3
LEFT JOIN public.t_armario_atributo_valor ap ON a.id_posicao = ap.id_valor AND ap.id_atributo = 2
LEFT JOIN LATERAL (
    SELECT
        t_locacao.id_usuario,
        t_locacao.dt_termino,
        t_locacao.id_tipo,
        t_locacao.id_status
    FROM public.t_locacao
    WHERE t_locacao.id_armario = a.id_armario AND t_locacao.id_status = 1
    ORDER BY t_locacao.id_locacao DESC
    LIMIT 1
) l ON true;
