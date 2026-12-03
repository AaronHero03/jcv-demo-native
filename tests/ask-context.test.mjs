// Pruebas del contexto del Asistente IA (/ask) con los datos reales de la migración de indicadores:
// ejecutan supabase/functions/_shared/askContext.ts (Node 24 quita los tipos de TypeScript al importar).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SURVEY_FACTS_TEXT, buildContext, rankIndicators } from '../supabase/functions/_shared/askContext.ts';
import { buildNumbersById, buildTitlesById, extractFigures, guardModelOutput } from '../supabase/functions/_shared/askGuard.ts';

/** Lee las tuplas "(...)" de los INSERT de la migración (cadenas con '' escapado, NULL, números y booleanos). */
function parseTuples(sql) {
  const tuples = [];
  for (const line of sql.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('(')) continue;
    const values = [];
    let i = 1;
    while (i < trimmed.length) {
      const c = trimmed[i];
      if (c === ' ' || c === ',') { i++; continue; }
      if (c === ')') break;
      if (c === "'") {
        let s = '';
        i++;
        while (i < trimmed.length) {
          if (trimmed[i] === "'" && trimmed[i + 1] === "'") { s += "'"; i += 2; }
          else if (trimmed[i] === "'") { i++; break; }
          else s += trimmed[i++];
        }
        values.push(s);
      } else {
        let token = '';
        while (i < trimmed.length && trimmed[i] !== ',' && trimmed[i] !== ')') token += trimmed[i++];
        token = token.trim();
        values.push(token === 'NULL' ? null : token === 'true' ? true : token === 'false' ? false : Number(token));
      }
    }
    tuples.push(values);
  }
  return tuples;
}

const sql = readFileSync(new URL('../supabase/migrations/20261123000400_full_amg_indicators.sql', import.meta.url), 'utf8');
const tuples = parseTuples(sql);
const indicators = tuples
  .filter((t) => t.length === 10 && typeof t[0] === 'string' && t[0].startsWith('Q_') && t[9] === true)
  .map(([id, dimension_id, title, question_text, , sample_size, average, positive_pct]) => ({
    id, dimension_id, title, question_text, sample_size, average, positive_pct,
  }));
const labels = new Map(
  tuples.filter((t) => t.length === 4 && typeof t[1] === 'number').map(([id, code, label]) => [`${id}|${code}`, label])
);
const summaries = tuples
  .filter((t) => t.length === 7 && t[0] === 'amg_2026')
  .map(([, indicator_id, code, filter_type, filter_value, count, pct]) => ({
    indicator_id, filter_type, filter_value, count, pct,
    indicator_options: { code, label: labels.get(`${indicator_id}|${code}`) ?? null },
  }));
const general = summaries.filter((s) => s.filter_type === 'general');

test('la migración se lee completa', () => {
  assert.ok(indicators.length >= 55, `indicadores: ${indicators.length}`);
  assert.ok(general.length >= 800, `resúmenes generales: ${general.length}`);
});

test('el contexto incluye todos los indicadores con su pregunta completa y resultados', () => {
  const ctx = buildContext(indicators, general);
  assert.equal(ctx.indicadores.length, indicators.length);
  const drugs = ctx.indicadores.find((i) => i.id === 'Q_37');
  assert.match(drugs.pregunta, /conseguir drogas/);
  assert.match(drugs.resultados, /Muy fácil: 52\.53% \(634\)/);
  const crime = ctx.indicadores.find((i) => i.id === 'Q_46');
  assert.match(crime.resultados, /Sí, de un delito: 9\.69%/);
  assert.equal(ctx.ficha.fuente, 'DOC-METODOLOGIA');
  assert.equal(ctx.desglose, undefined);
  // Tamaño razonable para el modelo (~30k tokens como máximo).
  const size = JSON.stringify(ctx).length;
  assert.ok(size < 120_000, `contexto de ${size} caracteres`);
});

test('el desglose se agrupa por indicador y grupo', () => {
  const rows = summaries.filter((s) => s.indicator_id === 'Q_8' && s.filter_type !== 'general');
  const ctx = buildContext(indicators, general, rows);
  const women = ctx.desglose.find((d) => d.grupo === 'Género: Mujer');
  assert.ok(women, JSON.stringify(ctx.desglose.map((d) => d.grupo)));
  assert.equal(women.id, 'Q_8');
  assert.ok(ctx.desglose.some((d) => d.grupo === 'Edad: 15-19'));
  assert.ok(ctx.desglose.some((d) => d.grupo === 'Estrato: Bajo'));
});

test('preguntas coloquiales encuentran su indicador (para el desglose)', () => {
  for (const [question, expected] of [
    ['¿Las mujeres sufren más asaltos o robos que los hombres?', 'Q_46'],
    ['¿Qué tan fácil es conseguir drogas para los jóvenes de 15 a 19?', 'Q_37'],
    ['¿Cómo se mueven las chicas por la ciudad?', 'Q_69'],
    ['¿Los hombres usan más ChatGPT o la IA?', 'Q_25'],
    ['¿A los jóvenes de estrato bajo les alcanza el dinero?', 'Q_32'],
    ['¿Las mujeres se sienten seguras en la escuela?', 'Q_16'],
    ['¿Los hombres son más felices que las mujeres?', 'Q_8'],
    ['¿Cómo está la salud mental de las mujeres?', 'Q_10'],
    ['¿Quién hace más ejercicio, hombres o mujeres?', 'Q_39'],
    ['¿Les interesa la política a los jóvenes de 25 a 29?', 'Q_66'],
  ]) {
    const top = rankIndicators(question, indicators, general).slice(0, 6);
    assert.ok(top.includes(expected), `${question} -> ${top.join(', ')}`);
  }
  // Sin tema reconocible: bienestar general.
  assert.deepEqual(rankIndicators('¿Las mujeres están mejor que los hombres?', indicators, general), ['Q_6', 'Q_8', 'Q_7']);
});

test('respuestas con cifras reales de indicadores no destacados pasan el validador', () => {
  const numbersById = buildNumbersById(indicators, general);
  numbersById.set('DOC-METODOLOGIA', extractFigures(SURVEY_FACTS_TEXT));
  const titlesById = buildTitlesById(indicators);
  titlesById.set('DOC-METODOLOGIA', SURVEY_FACTS_TEXT);
  const guard = (output) => guardModelOutput(output, { numbersById, titlesById, secretMarker: 'x' });

  for (const [answer, sources] of [
    ['El 52.5% considera muy fácil conseguir drogas y 22.5% algo fácil.', ['Q_37']],
    ['El 9.7% fue víctima de un delito en el último año y 1.2% de más de uno.', ['Q_46']],
    ['El 40.2% se mueve en camión o Macrobús y el 30.3% en vehículo particular.', ['Q_69']],
    ['El 36.3% nunca usa un chatbot de IA, pero 12.8% lo usa varias veces al día.', ['Q_25']],
    ['La encuesta se levantó del 25 de julio al 24 de agosto de 2026 con 1,207 jóvenes de 15 a 29 años.', ['DOC-METODOLOGIA']],
  ]) {
    const r = guard({ answer, sources });
    assert.equal(r.verdict, 'ok', `${answer} -> ${r.reason}`);
    assert.deepEqual(r.sources, sources);
  }
});
