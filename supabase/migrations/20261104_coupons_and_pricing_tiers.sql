-- 1. Tabela de Cupons Promocionais
CREATE TABLE IF NOT EXISTS t_cupom (
    id_cupom SERIAL PRIMARY KEY,
    cd_codigo VARCHAR(50) UNIQUE NOT NULL,
    ds_descricao VARCHAR(255),
    tp_desconto VARCHAR(20) NOT NULL CHECK (tp_desconto IN ('PORCENTAGEM', 'VALOR_FIXO')),
    vl_desconto NUMERIC(10, 2) NOT NULL,
    dt_validade TIMESTAMP WITH TIME ZONE,
    nr_limite_usos INTEGER DEFAULT NULL,
    nr_usos_atuais INTEGER DEFAULT 0,
    is_ativo BOOLEAN DEFAULT TRUE,
    dt_criacao TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Políticas RLS para t_cupom (se RLS estiver habilitado)
ALTER TABLE t_cupom ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Permitir leitura pública ou para autenticados em t_cupom"
    ON t_cupom FOR SELECT
    USING (true);

CREATE POLICY "Permitir gerenciamento de cupons para admins"
    ON t_cupom FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM t_usuario
            WHERE t_usuario.dc_email = auth.jwt() ->> 'email'
            AND t_usuario.is_adm = true
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM t_usuario
            WHERE t_usuario.dc_email = auth.jwt() ->> 'email'
            AND t_usuario.is_adm = true
        )
    );

-- 2. Suporte a novos planos e percentual econômico em t_configuracao
ALTER TABLE t_configuracao
    ADD COLUMN IF NOT EXISTS pc_desconto_posicao_baixa NUMERIC(5, 2) DEFAULT 25.00,
    ADD COLUMN IF NOT EXISTS vl_pequeno_mensal NUMERIC(10, 2) DEFAULT 25.00,
    ADD COLUMN IF NOT EXISTS vl_pequeno_trimestral NUMERIC(10, 2) DEFAULT 45.00,
    ADD COLUMN IF NOT EXISTS vl_grande_mensal NUMERIC(10, 2) DEFAULT 35.00,
    ADD COLUMN IF NOT EXISTS vl_grande_trimestral NUMERIC(10, 2) DEFAULT 65.00,
    ADD COLUMN IF NOT EXISTS is_planos_curtos_habilitados BOOLEAN DEFAULT TRUE;

-- 3. Registro do cupom utilizado na locação
ALTER TABLE t_locacao
    ADD COLUMN IF NOT EXISTS id_cupom INTEGER REFERENCES t_cupom(id_cupom),
    ADD COLUMN IF NOT EXISTS vl_desconto_aplicado NUMERIC(10, 2) DEFAULT 0.00;

-- 4. Função atômica para incrementar uso do cupom com segurança
CREATE OR REPLACE FUNCTION increment_coupon_usage(p_id_cupom INTEGER)
RETURNS VOID AS $$
BEGIN
    UPDATE t_cupom
    SET nr_usos_atuais = COALESCE(nr_usos_atuais, 0) + 1
    WHERE id_cupom = p_id_cupom;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
