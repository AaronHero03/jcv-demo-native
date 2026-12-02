-- Tablas que la app y las Edge Functions ya usan, pero que no se creaban en ninguna migración.
-- Debe correr antes de 20261123000400_full_amg_indicators.sql, que inserta en indicator_options/summaries.
-- Es reejecutable: si las tablas ya se crearon a mano en el proyecto remoto, solo agrega lo que falte.

-- 1. Diccionario de opciones por indicador
CREATE TABLE IF NOT EXISTS public.indicator_options (
  id SERIAL PRIMARY KEY,
  indicator_id TEXT NOT NULL REFERENCES public.indicators(id) ON DELETE CASCADE,
  code INT NOT NULL,
  label TEXT NOT NULL,
  is_positive BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (indicator_id, code)
);

-- 2. Resúmenes precalculados (AMG 2026). La encuesta Tec se agrega en vivo (ver migración de cierre).
CREATE TABLE IF NOT EXISTS public.indicator_summaries (
  id SERIAL PRIMARY KEY,
  dataset_source TEXT NOT NULL DEFAULT 'amg_2026' CHECK (dataset_source IN ('amg_2026', 'tec_2026')),
  indicator_id TEXT NOT NULL REFERENCES public.indicators(id) ON DELETE CASCADE,
  option_id INT NOT NULL REFERENCES public.indicator_options(id) ON DELETE CASCADE,
  filter_type TEXT NOT NULL CHECK (filter_type IN ('general', 'gender', 'age_group', 'estrato')),
  filter_value TEXT NOT NULL,
  count INT NOT NULL CHECK (count >= 0),
  pct NUMERIC(5,2) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now(),
  updated_by UUID,
  UNIQUE (dataset_source, indicator_id, option_id, filter_type, filter_value)
);
CREATE INDEX IF NOT EXISTS idx_summaries_lookup
  ON public.indicator_summaries (indicator_id, dataset_source, filter_type, filter_value);

-- 3. Favoritos por usuario
CREATE TABLE IF NOT EXISTS public.favorites (
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL CHECK (length(item_id) BETWEEN 1 AND 120),
  item_type TEXT NOT NULL CHECK (item_type IN ('indicator', 'news')),
  created_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (user_id, item_id)
);

-- 4. Bitácora del asistente IA (T7: nunca guarda el texto de la pregunta)
CREATE TABLE IF NOT EXISTS public.assistant_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID,
  status_code INT NOT NULL,
  question_length INT NOT NULL CHECK (question_length >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_assistant_logs_user_time ON public.assistant_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_assistant_logs_time ON public.assistant_logs (created_at DESC);

ALTER TABLE public.favorites ALTER COLUMN user_id SET DEFAULT auth.uid();

ALTER TABLE public.indicator_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.indicator_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.indicator_options, public.indicator_summaries, public.favorites, public.assistant_logs
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.indicator_options, public.indicator_summaries TO anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.favorites TO authenticated;
-- assistant_logs: sin permisos para la app; solo service_role (Edge Function /ask).
GRANT SELECT, INSERT ON public.assistant_logs TO service_role;
GRANT USAGE ON SEQUENCE public.assistant_logs_id_seq TO service_role;

-- Lectura pública solo de indicadores publicados (o de todo si es admin).
DROP POLICY IF EXISTS jcv_options_read ON public.indicator_options;
CREATE POLICY jcv_options_read ON public.indicator_options FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.indicators i WHERE i.id = indicator_id AND (i.is_published OR public.nico_is_admin()))
);
DROP POLICY IF EXISTS jcv_summaries_read ON public.indicator_summaries;
CREATE POLICY jcv_summaries_read ON public.indicator_summaries FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.indicators i WHERE i.id = indicator_id AND (i.is_published OR public.nico_is_admin()))
);

-- Cada usuario solo ve, agrega y borra sus propios favoritos.
DROP POLICY IF EXISTS jcv_favorites_select ON public.favorites;
CREATE POLICY jcv_favorites_select ON public.favorites FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS jcv_favorites_insert ON public.favorites;
CREATE POLICY jcv_favorites_insert ON public.favorites FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS jcv_favorites_delete ON public.favorites;
CREATE POLICY jcv_favorites_delete ON public.favorites FOR DELETE TO authenticated USING (user_id = auth.uid());
