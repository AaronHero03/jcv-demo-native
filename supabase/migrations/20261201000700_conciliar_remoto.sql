-- Concilia el proyecto remoto (configurado a mano en el SQL Editor antes de usar la CLI) con el
-- modelo de seguridad del repo. En una base creada solo con migraciones no cambia nada.
--
-- Por qué: las políticas RLS permisivas se suman con OR, así que una política manual abierta
-- anula las reglas del repo. En el diagnóstico del 1-dic-2026 había 33 políticas y un trigger
-- que no existen en ninguna migración, entre ellas escrituras directas que se saltan las RPC
-- validadas (nico_post_topic, nico_post_reply, nico_submit_survey, nico_set_publication).

-- 1. Políticas creadas a mano (no están en el repo). La app solo lee con las políticas nico_*/jcv_*
--    y escribe con RPC SECURITY DEFINER; los favoritos usan jcv_favorites_* (migración 150).
DROP POLICY IF EXISTS dimensions_admin_all ON public.dimensions;
DROP POLICY IF EXISTS dimensions_read ON public.dimensions;
DROP POLICY IF EXISTS donations_admin_select ON public.donations;
DROP POLICY IF EXISTS donations_select_own ON public.donations;
DROP POLICY IF EXISTS favorites_delete_own ON public.favorites;
DROP POLICY IF EXISTS favorites_insert_own ON public.favorites;
DROP POLICY IF EXISTS favorites_select_own ON public.favorites;
DROP POLICY IF EXISTS forum_replies_admin_all ON public.forum_replies;
DROP POLICY IF EXISTS replies_delete_own ON public.forum_replies;
DROP POLICY IF EXISTS replies_insert_own ON public.forum_replies;
DROP POLICY IF EXISTS replies_read ON public.forum_replies;
DROP POLICY IF EXISTS replies_read_own ON public.forum_replies;
DROP POLICY IF EXISTS forum_topics_admin_all ON public.forum_topics;
DROP POLICY IF EXISTS topics_delete_own ON public.forum_topics;
DROP POLICY IF EXISTS topics_insert_own ON public.forum_topics;
DROP POLICY IF EXISTS topics_read ON public.forum_topics;
DROP POLICY IF EXISTS topics_read_own ON public.forum_topics;
DROP POLICY IF EXISTS indicator_options_admin_all ON public.indicator_options;
DROP POLICY IF EXISTS indicator_options_read ON public.indicator_options;
DROP POLICY IF EXISTS indicator_summaries_admin_all ON public.indicator_summaries;
DROP POLICY IF EXISTS indicator_summaries_read ON public.indicator_summaries;
DROP POLICY IF EXISTS indicators_admin_all ON public.indicators;
DROP POLICY IF EXISTS indicators_read ON public.indicators;
DROP POLICY IF EXISTS news_admin_all ON public.news;
DROP POLICY IF EXISTS news_read ON public.news;
DROP POLICY IF EXISTS profiles_admin_select ON public.profiles;
DROP POLICY IF EXISTS profiles_admin_update ON public.profiles;
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
DROP POLICY IF EXISTS survey_questions_admin_all ON public.survey_questions;
DROP POLICY IF EXISTS survey_questions_read ON public.survey_questions;
DROP POLICY IF EXISTS submissions_admin_select ON public.survey_submissions;
DROP POLICY IF EXISTS submissions_insert_verified ON public.survey_submissions;
DROP POLICY IF EXISTS submissions_select_own ON public.survey_submissions;
DROP POLICY IF EXISTS surveys_admin_all ON public.surveys;
DROP POLICY IF EXISTS surveys_read ON public.surveys;

-- 2. Trigger manual duplicado. Los perfiles los crea on_auth_user_created_profile (migraciones 300 y 600),
--    que solo da el rol Tec con correo confirmado.
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- 3. RLS y permisos de tabla exactamente como en el repo (por si se crearon con los permisos por defecto).
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['dimensions','indicators','indicator_options','indicator_summaries','profiles',
                               'favorites','surveys','survey_questions','survey_submissions','news',
                               'forum_topics','forum_replies','donations','assistant_logs']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
  END LOOP;
END $$;

REVOKE ALL ON public.profiles, public.survey_submissions, public.donations,
  public.news, public.forum_topics, public.forum_replies, public.surveys,
  public.survey_questions, public.indicators, public.dimensions,
  public.indicator_options, public.indicator_summaries, public.favorites, public.assistant_logs
  FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.dimensions, public.indicators, public.news, public.surveys, public.survey_questions,
  public.indicator_options, public.indicator_summaries TO anon, authenticated;
GRANT SELECT (id,title,body,author_label,is_published,created_at) ON public.forum_topics TO anon, authenticated;
GRANT SELECT (id,topic_id,body,author_label,is_published,created_at) ON public.forum_replies TO anon, authenticated;
GRANT SELECT ON public.profiles, public.donations TO authenticated;
GRANT SELECT (survey_id, user_id, submitted_at) ON public.survey_submissions TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.favorites TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.donations TO service_role;
GRANT SELECT, INSERT ON public.assistant_logs TO service_role;
