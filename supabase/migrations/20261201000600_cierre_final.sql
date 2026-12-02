-- Cierre final: correcciones de datos, RPCs de filtrado/comparativa, agregación Tec en vivo,
-- roles Tec solo con correo confirmado y soporte para eliminar cuenta (derecho de cancelación).

-- ---------------------------------------------------------------------------
-- 1. Calidad de datos
-- ---------------------------------------------------------------------------
-- "No sabe/No contestó", "No aplica" y "Prefiero no responder" no son respuestas positivas.
UPDATE public.indicator_options
SET is_positive = false
WHERE is_positive
  AND (label ILIKE 'No sabe%' OR label ILIKE 'No aplica%' OR label ILIKE 'Prefiero no%' OR label ILIKE 'No contest%');

-- Dimensiones del catálogo inicial que quedaron sin indicadores tras la carga completa.
DELETE FROM public.dimensions d
WHERE NOT EXISTS (SELECT 1 FROM public.indicators i WHERE i.dimension_id = d.id);

-- ---------------------------------------------------------------------------
-- 2. Perfiles: el rol Tec solo se asigna cuando Supabase Auth confirmó el correo.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_email TEXT := lower(coalesce(NEW.email, ''));
  v_is_tec BOOLEAN := split_part(v_email, '@', 2) = 'tec.mx' AND NEW.email_confirmed_at IS NOT NULL;
BEGIN
  INSERT INTO public.profiles (id, email, role, is_tec_verified, first_name, last_name, phone)
  VALUES (
    NEW.id,
    v_email,
    CASE WHEN v_is_tec THEN 'tec_verified' ELSE 'user' END,
    v_is_tec,
    left(nullif(btrim(NEW.raw_user_meta_data ->> 'first_name'), ''), 80),
    left(nullif(btrim(NEW.raw_user_meta_data ->> 'last_name'), ''), 80),
    left(nullif(btrim(NEW.raw_user_meta_data ->> 'phone'), ''), 16)
  )
  ON CONFLICT (id) DO UPDATE SET
    first_name = coalesce(EXCLUDED.first_name, public.profiles.first_name),
    last_name = coalesce(EXCLUDED.last_name, public.profiles.last_name),
    phone = coalesce(EXCLUDED.phone, public.profiles.phone);
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_user_email_confirmed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_tec BOOLEAN := split_part(lower(coalesce(NEW.email, '')), '@', 2) = 'tec.mx' AND NEW.email_confirmed_at IS NOT NULL;
BEGIN
  UPDATE public.profiles
  SET email = lower(NEW.email),
      is_tec_verified = v_is_tec,
      role = CASE WHEN role = 'admin' THEN 'admin' WHEN v_is_tec THEN 'tec_verified' ELSE 'user' END
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_email_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_email_confirmed
  AFTER UPDATE OF email, email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_user_email_confirmed();

-- Corrige perfiles ya creados con el rol Tec sin correo confirmado.
UPDATE public.profiles p
SET is_tec_verified = false, role = 'user'
FROM auth.users u
WHERE u.id = p.id AND p.role = 'tec_verified' AND u.email_confirmed_at IS NULL;

-- ---------------------------------------------------------------------------
-- 3. Eliminar cuenta: los donativos y publicaciones del foro se conservan sin dueño.
-- ---------------------------------------------------------------------------
ALTER TABLE public.forum_topics ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.forum_replies ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.forum_topics DROP CONSTRAINT IF EXISTS forum_topics_user_id_fkey,
  ADD CONSTRAINT forum_topics_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.forum_replies DROP CONSTRAINT IF EXISTS forum_replies_user_id_fkey,
  ADD CONSTRAINT forum_replies_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.donations DROP CONSTRAINT IF EXISTS donations_user_id_fkey,
  ADD CONSTRAINT donations_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------------
-- 4. Encuesta Tec: agregación en vivo (nunca expone respuestas individuales).
-- ---------------------------------------------------------------------------
-- Mapa (encuesta, llave de respuesta) → indicador, con la lista de opciones mostrada al usuario.
CREATE OR REPLACE FUNCTION public.tec_answer_keys()
RETURNS TABLE (survey_id TEXT, answer_key TEXT, indicator_id TEXT, choices JSONB)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT q.survey_id, q.id, coalesce(q.indicator_id, q.id),
         CASE WHEN jsonb_typeof(q.options) = 'array' THEN q.options ELSE q.options -> 'options' END
  FROM public.survey_questions q
  WHERE jsonb_typeof(q.options) = 'array' OR q.options ->> 'type' = 'single'
  UNION ALL
  SELECT q.survey_id, item ->> 'id', item ->> 'id',
         CASE WHEN q.options ->> 'type' = 'grid' THEN q.options -> 'scale' ELSE '["Sí","No"]'::jsonb END
  FROM public.survey_questions q
  CROSS JOIN LATERAL jsonb_array_elements(q.options -> 'items') AS item
  WHERE q.options ->> 'type' IN ('grid', 'multi')
$$;

-- Mínimo de respuestas por corte para publicar resultados Tec (privacidad: evita reidentificación).
CREATE OR REPLACE FUNCTION public.tec_min_responses() RETURNS INT
LANGUAGE sql IMMUTABLE AS $$ SELECT 5 $$;

CREATE OR REPLACE FUNCTION public.tec_option_counts(p_indicator_id TEXT, p_filter_type TEXT, p_filter_value TEXT)
RETURNS TABLE (code INT, label TEXT, count INT, pct NUMERIC, is_positive BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH keys AS (
    SELECT * FROM public.tec_answer_keys()
  ),
  -- Una respuesta por persona: la más reciente.
  answers AS (
    SELECT DISTINCT ON (s.user_id) s.user_id, s.answers ->> k.answer_key AS value, k.choices
    FROM public.survey_submissions s
    JOIN keys k ON k.survey_id = s.survey_id AND k.indicator_id = p_indicator_id
    WHERE s.answers ? k.answer_key
    ORDER BY s.user_id, s.submitted_at DESC
  ),
  demo AS (
    SELECT s.user_id,
           max(CASE WHEN k.indicator_id = 'Q_71' THEN s.answers ->> k.answer_key END) AS gender,
           max(CASE WHEN k.indicator_id = 'Q_72' THEN s.answers ->> k.answer_key END) AS age
    FROM public.survey_submissions s
    JOIN keys k ON k.survey_id = s.survey_id AND k.indicator_id IN ('Q_71', 'Q_72')
    WHERE s.answers ? k.answer_key
    GROUP BY s.user_id
  ),
  filtered AS (
    SELECT a.* FROM answers a LEFT JOIN demo d ON d.user_id = a.user_id
    WHERE CASE p_filter_type
      WHEN 'general' THEN p_filter_value = 'all'
      WHEN 'gender' THEN d.gender = p_filter_value
      WHEN 'age_group' THEN d.age ~ '^[0-9]{1,2}$' AND CASE p_filter_value
        WHEN '15-19' THEN d.age::int BETWEEN 15 AND 19
        WHEN '20-24' THEN d.age::int BETWEEN 20 AND 24
        WHEN '25-29' THEN d.age::int BETWEEN 25 AND 29
        ELSE false END
      ELSE false END
  ),
  coded AS (
    SELECT coalesce(
      (SELECT o.code FROM public.indicator_options o
        WHERE o.indicator_id = p_indicator_id AND lower(btrim(o.label)) = lower(btrim(f.value)) LIMIT 1),
      (SELECT o.code FROM public.indicator_options o
        WHERE o.indicator_id = p_indicator_id
          AND o.code = (SELECT c.ord::int FROM jsonb_array_elements_text(f.choices) WITH ORDINALITY AS c(v, ord)
                        WHERE c.v = f.value LIMIT 1))
    ) AS code
    FROM filtered f
  ),
  totals AS (SELECT count(*)::int AS n FROM coded WHERE coded.code IS NOT NULL)
  SELECT o.code, o.label, count(c.code)::int,
         CASE WHEN t.n > 0 THEN round(count(c.code) * 100.0 / t.n, 2) ELSE 0 END,
         o.is_positive
  FROM public.indicator_options o
  CROSS JOIN totals t
  LEFT JOIN coded c ON c.code = o.code
  WHERE o.indicator_id = p_indicator_id AND t.n >= public.tec_min_responses()
  GROUP BY o.code, o.label, o.is_positive, t.n
  ORDER BY o.code
$$;

REVOKE ALL ON FUNCTION public.tec_answer_keys(), public.tec_option_counts(TEXT, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. RPCs públicas de solo lectura (MASVS-CODE-4: parámetros nombrados y lista blanca).
-- ---------------------------------------------------------------------------
-- En el proyecto remoto existían versiones hechas a mano con otras columnas de salida;
-- CREATE OR REPLACE no puede cambiar el tipo de retorno, así que se reemplazan.
DROP FUNCTION IF EXISTS public.compare_datasets(TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.get_filtered_indicator(TEXT, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.get_filtered_indicator(
  p_indicator_id TEXT, p_dataset_source TEXT, p_filter_type TEXT, p_filter_value TEXT)
RETURNS TABLE (code INT, label TEXT, count INT, pct NUMERIC, is_positive BOOLEAN)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
BEGIN
  IF p_filter_type IS NULL OR p_filter_type NOT IN ('general', 'gender', 'age_group', 'estrato')
     OR p_filter_value IS NULL OR length(p_filter_value) > 20 THEN
    RAISE EXCEPTION 'Filtro inválido.' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.indicators i
                 WHERE i.id = p_indicator_id AND (i.is_published OR public.nico_is_admin())) THEN
    RETURN;
  END IF;
  IF p_dataset_source = 'amg_2026' THEN
    RETURN QUERY
      SELECT o.code, o.label, s.count, s.pct, o.is_positive
      FROM public.indicator_summaries s
      JOIN public.indicator_options o ON o.id = s.option_id
      WHERE s.indicator_id = p_indicator_id AND s.dataset_source = 'amg_2026'
        AND s.filter_type = p_filter_type AND s.filter_value = p_filter_value
      ORDER BY o.code;
  ELSIF p_dataset_source = 'tec_2026' THEN
    RETURN QUERY SELECT * FROM public.tec_option_counts(p_indicator_id, p_filter_type, p_filter_value);
  ELSE
    RAISE EXCEPTION 'Fuente de datos inválida.' USING ERRCODE = '22023';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.compare_datasets(p_indicator_id TEXT, p_filter_type TEXT, p_filter_value TEXT)
RETURNS TABLE (dataset_source TEXT, code INT, label TEXT, count INT, pct NUMERIC, is_positive BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT 'amg_2026', r.* FROM public.get_filtered_indicator(p_indicator_id, 'amg_2026', p_filter_type, p_filter_value) r
  UNION ALL
  SELECT 'tec_2026', r.* FROM public.get_filtered_indicator(p_indicator_id, 'tec_2026', p_filter_type, p_filter_value) r
$$;

REVOKE ALL ON FUNCTION public.get_filtered_indicator(TEXT, TEXT, TEXT, TEXT), public.compare_datasets(TEXT, TEXT, TEXT)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_filtered_indicator(TEXT, TEXT, TEXT, TEXT), public.compare_datasets(TEXT, TEXT, TEXT)
  TO anon, authenticated;

-- Las funciones de trigger no deben poder invocarse desde la API.
REVOKE ALL ON FUNCTION public.handle_new_user_profile(), public.handle_user_email_confirmed() FROM PUBLIC, anon, authenticated;
