-- Diagnóstico del proyecto Supabase remoto (SOLO LECTURA).
-- Pégalo completo en Dashboard → SQL Editor → Run. No modifica datos:
-- las dos funciones van en pg_temp y desaparecen al cerrar la sesión.
-- El resultado no incluye correos ni datos personales, solo conteos y nombres de objetos.

CREATE OR REPLACE FUNCTION pg_temp.jcv_count(t TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE n BIGINT;
BEGIN
  IF to_regclass(t) IS NULL THEN RETURN 'NO EXISTE'; END IF;
  EXECUTE format('SELECT count(*) FROM %s', t) INTO n;
  RETURN n::TEXT;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.jcv_sql(q TEXT, guard TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE r TEXT;
BEGIN
  IF to_regclass(guard) IS NULL THEN RETURN 'NO EXISTE'; END IF;
  EXECUTE q INTO r;
  RETURN coalesce(r, '(vacío)');
EXCEPTION WHEN OTHERS THEN
  RETURN 'ERROR: ' || SQLERRM;
END $$;

SELECT revision, resultado FROM (
  SELECT 1 AS o, 'migraciones aplicadas (CLI)' AS revision,
    pg_temp.jcv_sql('SELECT string_agg(version, '', '' ORDER BY version) FROM supabase_migrations.schema_migrations',
                    'supabase_migrations.schema_migrations') AS resultado
  UNION ALL SELECT 2, 'tablas en public',
    (SELECT coalesce(string_agg(tablename, ', ' ORDER BY tablename), '(ninguna)') FROM pg_tables WHERE schemaname = 'public')
  UNION ALL SELECT 3, 'filas indicators', pg_temp.jcv_count('public.indicators')
  UNION ALL SELECT 4, 'filas indicator_options', pg_temp.jcv_count('public.indicator_options')
  UNION ALL SELECT 5, 'filas indicator_summaries', pg_temp.jcv_count('public.indicator_summaries')
  UNION ALL SELECT 6, 'filas surveys / survey_questions',
    pg_temp.jcv_count('public.surveys') || ' / ' || pg_temp.jcv_count('public.survey_questions')
  UNION ALL SELECT 7, 'filas survey_submissions', pg_temp.jcv_count('public.survey_submissions')
  UNION ALL SELECT 8, 'usuarios auth / perfiles',
    pg_temp.jcv_count('auth.users') || ' / ' || pg_temp.jcv_count('public.profiles')
  UNION ALL SELECT 9, 'perfiles por rol',
    pg_temp.jcv_sql('SELECT string_agg(role || '': '' || n, '', '') FROM (SELECT role, count(*) n FROM public.profiles GROUP BY role) s',
                    'public.profiles')
  UNION ALL SELECT 10, 'filas favorites / forum_topics / donations / assistant_logs',
    pg_temp.jcv_count('public.favorites') || ' / ' || pg_temp.jcv_count('public.forum_topics') || ' / ' ||
    pg_temp.jcv_count('public.donations') || ' / ' || pg_temp.jcv_count('public.assistant_logs')
  UNION ALL SELECT 11, 'tablas SIN RLS',
    (SELECT coalesce(string_agg(c.relname, ', ' ORDER BY c.relname), 'ninguna')
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity)
  UNION ALL SELECT 12, 'políticas RLS',
    (SELECT coalesce(string_agg(tablename || '.' || policyname, ', ' ORDER BY tablename, policyname), '(ninguna)')
       FROM pg_policies WHERE schemaname = 'public')
  UNION ALL SELECT 13, 'funciones en public',
    (SELECT coalesce(string_agg(DISTINCT p.proname, ', '), '(ninguna)')
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public')
  UNION ALL SELECT 14, 'triggers en auth.users',
    (SELECT coalesce(string_agg(tgname, ', ' ORDER BY tgname), '(ninguno)')
       FROM pg_trigger WHERE tgrelid = to_regclass('auth.users') AND NOT tgisinternal)
) d ORDER BY o;
