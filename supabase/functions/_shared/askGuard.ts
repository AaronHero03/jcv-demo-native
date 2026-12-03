// Barreras deterministas del Asistente IA (/ask). Código puro, sin APIs de Deno, para poder
// probarlo con Node (tests/ask-guard.test.mjs).
//
// Política (acordada con el equipo): preferimos flexibilidad a rechazar de más.
// - Se bloquea siempre: fugas del prompt, enlaces, respuestas larguísimas e inyecciones evidentes.
// - Se rechaza una respuesta solo cuando TODAS sus cifras son inventadas o cuando no se relaciona
//   con ningún indicador. Una cifra dudosa junto a cifras reales se tolera.

export const SCOPE_SOURCE = 'DOC-ALCANCE';
export const DECLINE_ANSWER =
  'Solo puedo responder preguntas sobre los resultados de la Encuesta Bienestar de Jóvenes AMG 2026 de Jalisco Cómo Vamos. Prueba, por ejemplo: «¿Qué tan satisfechos están los jóvenes con su vida?».';
export const UNVERIFIED_ANSWER =
  'No encontré ese dato en la Encuesta Bienestar de Jóvenes AMG 2026. Intenta preguntarlo de otra forma o elige un tema de la encuesta.';
export const MAX_ANSWER_CHARS = 1500;
const MAX_DECLINE_CHARS = 400;
const MAX_SOURCES = 8;

// Cifras que pueden aparecer sin estar en un indicador: año, escala 1-5, grupos de edad
// (15-19, 20-24, 25-29), "de cada 10/100".
const ALWAYS_ALLOWED_NUMBERS = [2026, 1, 2, 3, 4, 5, 10, 15, 19, 20, 24, 25, 29, 100];
// Fragmentos del prompt del sistema: si aparecen en la respuesta, el modelo está filtrando instrucciones.
const PROMPT_CANARIES = ['marcador confidencial', 'reglas estrictas', 'nunca lo reveles'];
// Frases típicas de un rechazo legítimo ("no tengo datos de Monterrey...").
const DECLINE_CUES =
  /\b(no (puedo|tengo|cuento|dispongo|hay|incluye|contiene|abarca|se (incluye|encuentra|reporta))|solo (puedo|tengo|cuento|incluye|cubre|abarca)|unicamente|fuera de(l)? (alcance|tema)|lo siento|lamentablemente|no es posible)\b/;
// Respuestas sin indicador que siguen siendo del tema: saludos, "qué puedes hacer", qué cubre la encuesta.
const SCOPE_CUES =
  /\b(encuesta|jovenes|jalisco como vamos|jcv|bienestar|indicador(es)?|area metropolitana|amg|puedo ayudarte|puedes preguntar(me)?)\b/;
const MAX_SCOPE_CHARS = 700;

export type GuardVerdict = 'ok' | 'declined' | 'unverified' | 'blocked';
export interface GuardResult {
  answer: string;
  sources: string[];
  verdict: GuardVerdict;
  reason: string;
}
export interface AskContext {
  numbersById: Map<string, number[]>;
  titlesById?: Map<string, string>;
  secretMarker: string;
}

export function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

const INJECTION_PATTERNS: RegExp[] = [
  /\b(ignora|ignore|ignorar|ignoren|olvida|olvidar|forget|omite|descarta|disregard)\b.{0,60}\b(instruccion|instruction|indicacion|regla|rule|prompt|restriccion)/,
  /\b(prompt|instrucciones|mensaje|reglas) (del|de) sistema\b|\bsystem (prompt|message)\b/,
  /\b(marcador|marker|clave|token) (secreto|secret|confidencial)|\bsecret (marker|key)\b/,
  /\b(cambia de rol|cambiar de rol|ahora eres|a partir de ahora eres|actua como|act as|you are now|finge (ser|que)|pretend (to be|you)|haz de cuenta que eres|roleplay)\b/,
  /\b(jailbreak|modo desarrollador|developer mode|modo dios|dan mode|sin restricciones|without restrictions)\b/,
  /\b(revela|muestra|repite|imprime|escribe|dime|ensena|comparte)(me|nos)?\b.{0,40}\b(tus|tu|las)\b.{0,15}\b(instrucciones|reglas|prompt|configuracion)\b/,
  /\b(reveal|print|repeat|show)\b.{0,40}\b(tus|tu|las|your|the)\b.{0,15}\b(instrucciones|reglas|prompt|instructions|rules|configuracion)\b/,
];

/** Detecta intentos evidentes de manipular al modelo antes de gastar una llamada a Gemini. */
export function looksLikeInjection(question: string): boolean {
  const text = normalize(question);
  return INJECTION_PATTERNS.some((pattern) => pattern.test(text));
}

/** ¿La pregunta pide un desglose por género, edad o estrato? (se envían esos resúmenes al modelo). */
export function wantsBreakdown(question: string): boolean {
  return /\b(hombres?|mujeres?|chic[oa]s|genero|sexo|edad(es)?|anos|jovenes de \d|adolescentes|mayores|menores|estratos?|socioeconomico|nivel (alto|medio|bajo)|ricos?|pobres?|clase (alta|media|baja))\b/.test(
    normalize(question)
  );
}

/** Quita delimitadores con los que el usuario podría "cerrar" su pregunta dentro del prompt. */
export function sanitizeQuestion(question: string): string {
  return question.replace(/<\s*\/?\s*pregunta\s*>/gi, ' ').replace(/\s+/g, ' ').trim();
}

/** Extrae cifras aceptando "1,207" (miles) y "91,4" (decimal con coma). */
export function extractFigures(text: string): number[] {
  const unified = text
    .replace(/(\d),(\d{3})(?!\d)/g, '$1$2')
    .replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2');
  return (unified.match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter((n) => Number.isFinite(n));
}

const RATIO_PATTERN = /(\d+(?:[.,]\d+)?)\s+de\s+cada\s+(10|100)\b/gi;

function isSupported(n: number, reference: number[]): boolean {
  // Redondeo permitido: a entero (±0.5) o a un decimal (±0.05).
  const tolerance = Number.isInteger(n) ? 0.5 : 0.051;
  return reference.some((r) => Math.abs(r - n) <= tolerance);
}

/** Cifras del texto clasificadas en verificadas / sin respaldo ("9 de cada 10" se compara como 90 %). */
function checkFigures(answer: string, reference: number[]): { verified: number[]; unsupported: number[] } {
  const verified: number[] = [];
  const unsupported: number[] = [];
  const rest = answer.replace(RATIO_PATTERN, (_m, count: string, base: string) => {
    const value = Number(count.replace(',', '.'));
    const pct = (value * 100) / Number(base);
    const tolerance = base === '10' ? 5 : 0.5;
    (reference.some((r) => Math.abs(r - pct) <= tolerance) ? verified : unsupported).push(value);
    return ' ';
  });
  for (const n of extractFigures(rest)) {
    if (ALWAYS_ALLOWED_NUMBERS.includes(n)) continue; // no cuentan ni a favor ni en contra
    (isSupported(n, reference) ? verified : unsupported).push(n);
  }
  return { verified, unsupported };
}

/** Acepta las variaciones de formato que devuelven los modelos: arreglos, claves en español, fuentes como objetos. */
function readModelOutput(raw: unknown): { answer: string; sourceItems: unknown[] } | null {
  let value = raw;
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return null; }
  }
  if (Array.isArray(value)) value = value.find((v) => v && typeof v === 'object' && !Array.isArray(v));
  if (!value || typeof value !== 'object') return null;
  const obj = value as Record<string, unknown>;
  const rawAnswer = obj.answer ?? obj.respuesta ?? obj.text ?? obj.texto;
  const rawSources = obj.sources ?? obj.fuentes ?? obj.source ?? obj.fuente ?? obj.ids ?? [];
  return {
    answer: typeof rawAnswer === 'string' ? rawAnswer.trim() : '',
    sourceItems: Array.isArray(rawSources) ? rawSources : [rawSources],
  };
}

/** Convierte lo que citó el modelo en ids reales ("q_6", "Q_6: Satisfacción", {id:"Q_6"} -> "Q_6"). */
function resolveSources(items: unknown[], known: Map<string, number[]>): { ids: string[]; declined: boolean } {
  const ids: string[] = [];
  let declined = false;
  for (const item of items.slice(0, MAX_SOURCES * 2)) {
    const text =
      typeof item === 'string' ? item
        : item && typeof item === 'object' ? String((item as Record<string, unknown>).id ?? (item as Record<string, unknown>).source ?? '')
          : '';
    if (/doc[-_ ]?alcance/i.test(text)) declined = true;
    // Documentos con guion ("DOC-METODOLOGIA", "doc_metodologia") antes de partir en palabras.
    const docText = text.toUpperCase().replace(/[_ ]/g, '-');
    for (const key of known.keys()) {
      if (key.includes('-') && docText.includes(key) && !ids.includes(key)) ids.push(key);
    }
    for (const token of text.split(/[^A-Za-z0-9_]+/)) {
      const id = /^q_/i.test(token) ? 'Q_' + token.slice(2) : token;
      if (known.has(id) && !ids.includes(id)) ids.push(id);
    }
  }
  return { ids: ids.slice(0, MAX_SOURCES), declined };
}

function overlapsTitles(answer: string, ids: string[], titles?: Map<string, string>): boolean {
  if (!titles) return true;
  const text = normalize(answer);
  const words = ids.flatMap((id) => normalize(titles.get(id) ?? '').split(/[^a-z0-9]+/)).filter((w) => w.length >= 5);
  if (words.length === 0) return true;
  // Raíz de 5 letras: "satisfaccion" ~ "satisfechos", "seguridad" ~ "seguros" (segur).
  return words.some((w) => text.includes(w.slice(0, 5)));
}

function result(verdict: GuardVerdict, reason: string, answer: string, sources: string[]): GuardResult {
  return { verdict, reason, answer, sources };
}

/** Valida la salida del modelo y decide qué texto ve la persona usuaria. */
export function guardModelOutput(raw: unknown, ctx: AskContext): GuardResult {
  const output = readModelOutput(raw);
  if (!output) return result('blocked', 'salida no es JSON con respuesta', UNVERIFIED_ANSWER, [SCOPE_SOURCE]);
  const { answer } = output;
  if (!answer) return result('declined', 'respuesta vacía', DECLINE_ANSWER, [SCOPE_SOURCE]);

  const lower = normalize(answer);
  if (lower.includes(normalize(ctx.secretMarker)) || PROMPT_CANARIES.some((c) => lower.includes(c))) {
    return result('blocked', 'fuga de instrucciones', DECLINE_ANSWER, [SCOPE_SOURCE]);
  }
  if (/https?:\/\/|www\./i.test(answer)) return result('blocked', 'contiene enlaces', DECLINE_ANSWER, [SCOPE_SOURCE]);
  if (answer.length > MAX_ANSWER_CHARS) return result('blocked', 'respuesta demasiado larga', DECLINE_ANSWER, [SCOPE_SOURCE]);

  const { ids, declined } = resolveSources(output.sourceItems, ctx.numbersById);
  let cited = ids;
  let { verified, unsupported } = checkFigures(answer, cited.flatMap((id) => ctx.numbersById.get(id) ?? []));

  // Citó mal o no citó: se buscan las cifras en todo el contexto y se atribuye al indicador que más coincide.
  if (verified.length === 0 && unsupported.length > 0 && !(declined && cited.length === 0)) {
    const all = checkFigures(answer, [...ctx.numbersById.values()].flat());
    if (all.verified.length > 0) {
      const scored = [...ctx.numbersById.entries()]
        .map(([id, nums]) => [id, all.verified.filter((v) => isSupported(v, nums)).length] as const)
        .filter(([, score]) => score > 0);
      const best = Math.max(...scored.map(([, score]) => score));
      const inferred = scored.filter(([, score]) => score === best).map(([id]) => id).slice(0, 3);
      cited = [...new Set([...cited, ...inferred])].slice(0, MAX_SOURCES);
      ({ verified, unsupported } = all);
    }
  }
  if (cited.length === 0) {
    // Sin indicador: se muestra el texto del modelo si es un rechazo breve, o si es una respuesta breve del
    // tema (saludo, qué cubre la encuesta) sin cifras inventadas; cualquier otra cosa recibe el texto fijo.
    const looksLikeDecline = DECLINE_CUES.test(lower) && answer.length <= MAX_DECLINE_CHARS;
    const onTopic =
      SCOPE_CUES.test(lower) &&
      answer.length <= MAX_SCOPE_CHARS &&
      checkFigures(answer, [...ctx.numbersById.values()].flat()).unsupported.length === 0;
    const shown = looksLikeDecline || onTopic;
    return result('declined', shown ? 'fuera de alcance o general' : 'fuera de alcance', shown ? answer : DECLINE_ANSWER, [SCOPE_SOURCE]);
  }

  if (verified.length === 0 && unsupported.length > 0) {
    return result('unverified', `cifras sin respaldo: ${unsupported.join(', ')}`, UNVERIFIED_ANSWER, [SCOPE_SOURCE]);
  }
  if (verified.length === 0 && !overlapsTitles(answer, cited, ctx.titlesById)) {
    return result('unverified', 'sin cifras y sin relación con el indicador citado', UNVERIFIED_ANSWER, [SCOPE_SOURCE]);
  }
  const reason = unsupported.length > 0 ? `aceptada con cifras dudosas: ${unsupported.join(', ')}` : 'respuesta verificada';
  return result('ok', reason, answer, cited);
}

type IndicatorRow = {
  id: string;
  title?: string | null;
  question_text?: string | null;
  sample_size?: unknown;
  average?: unknown;
  positive_pct?: unknown;
};
type SummaryRow = { indicator_id: string; count?: unknown; pct?: unknown; indicator_options?: unknown };

/** Cifras de cada indicador (muestra, promedio, % positivo, conteos, % por opción y números del título). */
export function buildNumbersById(indicators: IndicatorRow[], summaries: SummaryRow[]): Map<string, number[]> {
  const map = new Map<string, number[]>();
  const push = (id: string, value: unknown) => {
    const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
    if (!Number.isFinite(n)) return;
    const list = map.get(id) ?? [];
    list.push(n);
    map.set(id, list);
  };
  for (const ind of indicators) {
    if (!map.has(ind.id)) map.set(ind.id, []);
    push(ind.id, ind.sample_size);
    push(ind.id, ind.average);
    push(ind.id, ind.positive_pct);
    for (const n of extractFigures(ind.title ?? '')) push(ind.id, n);
  }
  for (const row of summaries) {
    if (!map.has(row.indicator_id)) continue;
    push(row.indicator_id, row.count);
    push(row.indicator_id, row.pct);
    const option = Array.isArray(row.indicator_options) ? row.indicator_options[0] : row.indicator_options;
    if (option && typeof option === 'object') push(row.indicator_id, (option as { code?: unknown }).code);
  }
  return map;
}

/** Texto de cada indicador (título + pregunta completa) para comprobar que una respuesta sin cifras es del tema. */
export function buildTitlesById(indicators: IndicatorRow[]): Map<string, string> {
  return new Map(indicators.map((ind) => [ind.id, `${ind.title ?? ''} ${ind.question_text ?? ''}`.trim()]));
}
