-- Migração para suporte a planos curtos (Mensal = 3, Trimestral = 4)
-- e registro robusto de cupons no fluxo de reserva de armários

CREATE OR REPLACE FUNCTION public.reserve_locker_for_payment(
  p_user_id BIGINT,
  p_locker_id BIGINT,
  p_type_id INTEGER,
  p_previous_rental_id BIGINT DEFAULT NULL,
  p_reservation_minutes INTEGER DEFAULT 60
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_id BIGINT;
  v_existing_expiration TIMESTAMPTZ;
  v_new_id BIGINT;
  v_expiration TIMESTAMPTZ;
  v_locker_status INTEGER;
  v_previous RECORD;
BEGIN
  -- Validar parâmetros (1: Semestral, 2: Anual, 3: Mensal, 4: Trimestral)
  IF p_user_id IS NULL OR p_locker_id IS NULL OR p_type_id NOT IN (1, 2, 3, 4) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'INVALID_RESERVATION_DATA';
  END IF;

  -- Serializar qualquer operação sobre este armário físico
  PERFORM pg_advisory_xact_lock(p_locker_id);

  SELECT id_status
    INTO v_locker_status
  FROM public.t_armario
  WHERE id_armario = p_locker_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'LOCKER_NOT_FOUND';
  END IF;

  -- Expirar reservas pendentes antigas
  UPDATE public.t_locacao
  SET id_status = 3,
      dt_expiracao_reserva = NULL
  WHERE id_armario = p_locker_id
    AND id_status = 5
    AND dt_expiracao_reserva <= NOW();

  -- Se o mesmo usuário já tem uma reserva pendente válida, reutilizar
  SELECT id_locacao, dt_expiracao_reserva
    INTO v_existing_id, v_existing_expiration
  FROM public.t_locacao
  WHERE id_armario = p_locker_id
    AND id_usuario = p_user_id
    AND id_status = 5
    AND dt_expiracao_reserva > NOW()
  ORDER BY id_locacao DESC
  LIMIT 1
  FOR UPDATE;

  IF v_existing_id IS NOT NULL THEN
    UPDATE public.t_armario SET id_status = 5 WHERE id_armario = p_locker_id;
    RETURN jsonb_build_object(
      'id_locacao', v_existing_id,
      'dt_expiracao_reserva', v_existing_expiration,
      'reused', true
    );
  END IF;

  -- Verificar se já está ocupado por contrato ativo
  IF EXISTS (
    SELECT 1
    FROM public.t_locacao
    WHERE id_armario = p_locker_id
      AND id_status = 1
      AND (p_previous_rental_id IS NULL OR id_locacao <> p_previous_rental_id)
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'LOCKER_ALREADY_OCCUPIED';
  END IF;

  -- Verificar se está reservado por outro usuário
  IF EXISTS (
    SELECT 1
    FROM public.t_locacao
    WHERE id_armario = p_locker_id
      AND id_status = 5
      AND dt_expiracao_reserva > NOW()
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'LOCKER_ALREADY_RESERVED';
  END IF;

  -- Respeitar reserva de fila de espera
  IF v_locker_status = 5 AND EXISTS (
    SELECT 1
    FROM public.t_fila_espera
    WHERE id_armario = p_locker_id
      AND id_status = 2
      AND id_usuario <> p_user_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'LOCKER_RESERVED_FOR_ANOTHER_USER';
  END IF;

  IF v_locker_status NOT IN (1, 5) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'LOCKER_PHYSICALLY_UNAVAILABLE';
  END IF;

  -- Caso de renovação: marcar locação anterior
  IF p_previous_rental_id IS NOT NULL THEN
    SELECT *
      INTO v_previous
    FROM public.t_locacao
    WHERE id_locacao = p_previous_rental_id
    FOR UPDATE;

    IF NOT FOUND
       OR v_previous.id_usuario <> p_user_id
       OR v_previous.id_armario <> p_locker_id
       OR v_previous.id_status <> 1 THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_RENEWAL_RENTAL';
    END IF;

    UPDATE public.t_locacao
    SET id_status = 4
    WHERE id_locacao = p_previous_rental_id;
  END IF;

  v_expiration := NOW() + make_interval(mins => GREATEST(5, LEAST(p_reservation_minutes, 10080)));

  -- Inserir nova locação com o término adequado para o tipo de plano:
  -- 3: Mensal (30 dias)
  -- 4: Trimestral (90 dias)
  -- 1: Semestral (6 meses)
  -- 2: Anual (1 ano)
  INSERT INTO public.t_locacao (
    id_armario,
    id_usuario,
    id_tipo,
    id_status,
    dt_inicio,
    dt_termino,
    dt_expiracao_reserva
  )
  VALUES (
    p_locker_id,
    p_user_id,
    p_type_id,
    5,
    CURRENT_DATE,
    CASE 
      WHEN p_type_id = 3 THEN CURRENT_DATE + INTERVAL '30 days'
      WHEN p_type_id = 4 THEN CURRENT_DATE + INTERVAL '90 days'
      WHEN p_type_id = 1 THEN CURRENT_DATE + INTERVAL '6 months'
      ELSE CURRENT_DATE + INTERVAL '1 year'
    END,
    v_expiration
  )
  RETURNING id_locacao INTO v_new_id;

  UPDATE public.t_armario
  SET id_status = 5
  WHERE id_armario = p_locker_id;

  RETURN jsonb_build_object(
    'id_locacao', v_new_id,
    'dt_expiracao_reserva', v_expiration,
    'reused', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_locker_for_payment(BIGINT, BIGINT, INTEGER, BIGINT, INTEGER)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_locker_for_payment(BIGINT, BIGINT, INTEGER, BIGINT, INTEGER)
  TO service_role;
