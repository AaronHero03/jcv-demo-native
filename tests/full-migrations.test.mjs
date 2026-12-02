// Aplica TODAS las migraciones en orden sobre PostgreSQL (PGlite) y verifica RLS, RPCs y la
// agregación en vivo de la encuesta Tec. Evidencia para Stage 4 (MASVS-AUTH, MASVS-CODE-4, PRIVACY).
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const migrationsDir = new URL('../supabase/migrations/', import.meta.url);
const uid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');

async function as(id) {
  await db.exec('RESET ROLE');
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [id || '']);
  await db.exec(id ? 'SET ROLE authenticated' : 'SET ROLE anon');
}
async function asAdminDb() {
  await db.exec('RESET ROLE');
}
async function createUser(n, email, confirmed = true) {
  await asAdminDb();
  await db.query(
    "INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES ($1,$2,$3,'{\"first_name\":\"Prueba\"}')",
    [uid(n), email, confirmed ? new Date().toISOString() : null]
  );
  return uid(n);
}
const quick = (gender, q6) => ({
  rapida_Q_2: 'Zapopan', rapida_Q_71: gender, rapida_Q_6: q6, rapida_Q_7: 'Alta', rapida_Q_8: 'Muy feliz',
});

before(async () => {
  await db.exec(`CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb);
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO anon,authenticated;
    GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;`);
  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    try {
      await db.exec(await readFile(new URL(file, migrationsDir), 'utf8'));
    } catch (error) {
      throw new Error(`La migración ${file} falló: ${error.message}`);
    }
  }
});

test('las migraciones cargan los 177 indicadores y sus resúmenes AMG', async () => {
  await asAdminDb();
  const { rows } = await db.query('SELECT count(*)::int AS n FROM public.indicators');
  assert.equal(rows[0].n, 177);
  const orphan = await db.query(
    'SELECT count(*)::int AS n FROM public.dimensions d WHERE NOT EXISTS (SELECT 1 FROM public.indicators i WHERE i.dimension_id = d.id)'
  );
  assert.equal(orphan.rows[0].n, 0);
});

test('get_filtered_indicator es público, respeta la lista blanca y no cuenta "No sabe" como positivo', async () => {
  await as(null);
  const { rows } = await db.query("SELECT * FROM public.get_filtered_indicator('Q_6','amg_2026','general','all')");
  assert.equal(rows.length, 6);
  assert.equal(rows.reduce((a, r) => a + r.count, 0), 1207);
  assert.equal(rows.find((r) => r.code === 6).is_positive, false);
  await assert.rejects(db.query("SELECT * FROM public.get_filtered_indicator('Q_6','amg_2026','x; drop table','all')"));
  await assert.rejects(db.query("SELECT * FROM public.get_filtered_indicator('Q_6','otra','general','all')"));
});

test('anon no puede leer bitácoras ni favoritos ni llamar la agregación interna', async () => {
  await as(null);
  await assert.rejects(db.query('SELECT * FROM public.assistant_logs'));
  await assert.rejects(db.query('SELECT * FROM public.favorites'));
  await assert.rejects(db.query("SELECT * FROM public.tec_option_counts('Q_6','general','all')"));
});

test('el rol Tec solo se asigna con correo confirmado', async () => {
  const pending = await createUser(100, 'pendiente@tec.mx', false);
  await asAdminDb();
  let { rows } = await db.query('SELECT role, is_tec_verified FROM public.profiles WHERE id=$1', [pending]);
  assert.deepEqual(rows[0], { role: 'user', is_tec_verified: false });
  await db.query('UPDATE auth.users SET email_confirmed_at = now() WHERE id=$1', [pending]);
  ({ rows } = await db.query('SELECT role, is_tec_verified FROM public.profiles WHERE id=$1', [pending]));
  assert.deepEqual(rows[0], { role: 'tec_verified', is_tec_verified: true });
});

test('favoritos: cada usuario solo administra los suyos', async () => {
  const a = await createUser(200, 'a@example.org');
  const b = await createUser(201, 'b@example.org');
  await as(a);
  await db.query("INSERT INTO public.favorites(user_id,item_id,item_type) VALUES ($1,'Q_6','indicator')", [a]);
  await assert.rejects(db.query("INSERT INTO public.favorites(user_id,item_id,item_type) VALUES ($1,'Q_7','indicator')", [b]));
  await as(b);
  assert.equal((await db.query('SELECT * FROM public.favorites')).rows.length, 0);
  await db.query("DELETE FROM public.favorites WHERE item_id='Q_6'");
  await as(a);
  assert.equal((await db.query('SELECT * FROM public.favorites')).rows.length, 1);
});

test('encuesta Tec: agregación en vivo con mínimo de 5 respuestas y filtro por género', async () => {
  const answers = [
    ['Mujer', 'Muy satisfecha(o)'], ['Mujer', 'Algo satisfecha(o)'], ['Hombre', 'Muy satisfecha(o)'],
    ['Hombre', 'Poco satisfecha(o)'], ['Mujer', 'Muy satisfecha(o)'], ['Mujer', 'Muy satisfecha(o)'],
  ];
  const ids = [];
  for (let i = 0; i < answers.length; i++) ids.push(await createUser(300 + i, `alumno${i}@tec.mx`));

  for (let i = 0; i < 4; i++) {
    await as(ids[i]);
    await db.query("SELECT public.nico_submit_survey('bienestar-rapida-5q',$1::jsonb)", [JSON.stringify(quick(...answers[i]))]);
  }
  await as(null);
  let { rows } = await db.query("SELECT * FROM public.get_filtered_indicator('Q_6','tec_2026','general','all')");
  assert.equal(rows.length, 0, 'con menos de 5 respuestas no se publica nada');

  for (let i = 4; i < answers.length; i++) {
    await as(ids[i]);
    await db.query("SELECT public.nico_submit_survey('bienestar-rapida-5q',$1::jsonb)", [JSON.stringify(quick(...answers[i]))]);
  }
  await as(null);
  ({ rows } = await db.query("SELECT * FROM public.get_filtered_indicator('Q_6','tec_2026','general','all')"));
  assert.equal(rows.reduce((a, r) => a + r.count, 0), 6);
  assert.equal(rows.find((r) => r.code === 5).count, 4);

  // Q_7 usa etiquetas distintas al diccionario ("Alta" vs "Algo alta"): se mapea por posición.
  ({ rows } = await db.query("SELECT * FROM public.get_filtered_indicator('Q_7','tec_2026','general','all')"));
  assert.equal(rows.find((r) => r.code === 4).count, 6);

  ({ rows } = await db.query("SELECT * FROM public.get_filtered_indicator('Q_6','tec_2026','gender','Hombre')"));
  assert.equal(rows.length, 0, 'el corte de 2 hombres no se publica');

  ({ rows } = await db.query("SELECT * FROM public.compare_datasets('Q_6','general','all')"));
  assert.ok(rows.some((r) => r.dataset_source === 'amg_2026'));
  assert.ok(rows.some((r) => r.dataset_source === 'tec_2026'));
});

test('eliminar una cuenta conserva donativos y foro sin dueño', async () => {
  const id = await createUser(400, 'borrar@example.org');
  await as(id);
  const topic = (await db.query("SELECT public.nico_post_topic('Tema','Texto') AS id")).rows[0].id;
  await asAdminDb();
  await db.query("INSERT INTO public.donations(user_id,amount_mxn,stripe_session_id) VALUES ($1,50,'cs_test_borrar')", [id]);
  await db.query('DELETE FROM auth.users WHERE id=$1', [id]);
  const t = await db.query('SELECT user_id FROM public.forum_topics WHERE id=$1', [topic]);
  assert.equal(t.rows[0].user_id, null);
  const d = await db.query("SELECT user_id FROM public.donations WHERE stripe_session_id='cs_test_borrar'");
  assert.equal(d.rows[0].user_id, null);
});

test('el proyecto remoto configurado a mano queda igual al repo tras reaplicar las migraciones', async () => {
  await asAdminDb();
  // Simula lo que había en Supabase: políticas abiertas hechas a mano y un trigger que da rol Tec sin confirmar.
  await db.exec(`
    CREATE POLICY topics_read ON public.forum_topics FOR SELECT USING (true);
    CREATE POLICY submissions_insert_verified ON public.survey_submissions FOR INSERT WITH CHECK (true);
    CREATE POLICY favorites_select_own ON public.favorites FOR SELECT USING (true);
    GRANT ALL ON public.forum_topics, public.survey_submissions, public.profiles TO anon, authenticated;
    CREATE FUNCTION public.legacy_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
    BEGIN
      UPDATE public.profiles SET role = 'tec_verified', is_tec_verified = true
       WHERE id = NEW.id AND NEW.email LIKE '%@tec.mx';
      RETURN NEW;
    END $$;
    CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.legacy_new_user();
    INSERT INTO public.forum_topics (title, author_label, body, is_published) VALUES ('Oculto', 'Admin', 'No visible', false);
    -- RPCs hechas a mano con otro tipo de retorno (error 42P13 al aplicar la 600 en el Dashboard).
    DROP FUNCTION public.compare_datasets(TEXT, TEXT, TEXT);
    DROP FUNCTION public.get_filtered_indicator(TEXT, TEXT, TEXT, TEXT);
    CREATE FUNCTION public.get_filtered_indicator(p_indicator_id TEXT, p_dataset_source TEXT, p_filter_type TEXT, p_filter_value TEXT)
      RETURNS TABLE (option_code INT, option_label TEXT, count BIGINT, pct NUMERIC)
      LANGUAGE sql AS $$ SELECT 1, 'x', 1::BIGINT, 1.0 $$;
    CREATE FUNCTION public.compare_datasets(p_indicator_id TEXT, p_filter_type TEXT, p_filter_value TEXT)
      RETURNS TABLE (dataset_source TEXT, option_code INT, count BIGINT)
      LANGUAGE sql AS $$ SELECT 'amg_2026', 1, 1::BIGINT $$;
  `);
  // Lo que corre `db push --include-all` después de marcar 100 y 300 como aplicadas.
  for (const file of [
    '20261120000150_analytics_favorites_logs.sql', '20261120000200_nico_catalog.sql',
    '20261123000400_full_amg_indicators.sql', '20261123000500_quick_5q_survey.sql',
    '20261201000600_cierre_final.sql', '20261201000700_conciliar_remoto.sql',
  ]) {
    await db.exec(await readFile(new URL(file, migrationsDir), 'utf8'));
  }
  const { rows: policies } = await db.query(
    "SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND policyname !~ '^(nico_|jcv_)'"
  );
  assert.deepEqual(policies, []);
  const { rows: triggers } = await db.query(
    "SELECT tgname FROM pg_trigger WHERE tgrelid = 'auth.users'::regclass AND NOT tgisinternal ORDER BY tgname"
  );
  assert.deepEqual(triggers.map((t) => t.tgname), ['on_auth_user_created_profile', 'on_auth_user_email_confirmed']);

  const sneaky = await createUser(90, 'sin.confirmar@tec.mx', false);
  const { rows: role } = await db.query('SELECT role FROM public.profiles WHERE id = $1', [sneaky]);
  assert.equal(role[0].role, 'user');

  await as(null);
  const { rows: hidden } = await db.query("SELECT count(*)::int AS n FROM public.forum_topics WHERE title = 'Oculto'");
  assert.equal(hidden[0].n, 0);
  await as(sneaky);
  await assert.rejects(db.query(
    "INSERT INTO public.survey_submissions (survey_id, user_id, answers) VALUES ('x', $1, '{}')", [sneaky]
  ));
  await as(null);
  const { rows: rpc } = await db.query(
    "SELECT * FROM public.compare_datasets('Q_16', 'general', 'all') WHERE dataset_source = 'amg_2026'"
  );
  assert.ok(rpc.length > 0);
  assert.deepEqual(Object.keys(rpc[0]), ['dataset_source', 'code', 'label', 'count', 'pct', 'is_positive']);
  await asAdminDb();
  const { rows: count } = await db.query('SELECT count(*)::int AS n FROM public.indicators');
  assert.equal(count[0].n, 177);

  const sql = await readFile(new URL('../supabase/diagnostico_remoto.sql', import.meta.url), 'utf8');
  const results = await db.exec(sql);
  const byName = Object.fromEntries(results.at(-1).rows.map((r) => [r.revision, r.resultado]));
  assert.equal(byName['filas indicators'], '177');
  assert.equal(byName['migraciones aplicadas (CLI)'], 'NO EXISTE');
  assert.equal(byName['tablas SIN RLS'], 'ninguna');
  assert.match(byName['políticas RLS'], /favorites\.jcv_favorites_select/);
});
