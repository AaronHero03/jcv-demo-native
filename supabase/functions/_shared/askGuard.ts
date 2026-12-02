// Barreras deterministas del Asistente IA (/ask). Código puro, sin APIs de Deno, para poder
// probarlo con Node (tests/ask-guard.test.mjs). El modelo puede equivocarse o ser manipulado;
// estas reglas deciden qué llega realmente al usuario.

export const SCOPE_SOURCE = 'DOC-ALCANCE';
export const DECLINE_ANSWER =
  'Solo puedo responder preguntas sobre los resultados de la Encuesta Bienestar de Jóvenes AMG 2026 de Jalisco Cómo Vamos.';
export const UNVERIFIED_ANSWER = 'No cuento con ese dato verificado en la Encuesta Bienestar de Jóvenes 2026.';
export const MAX_ANSWER_CHARS = 1200;
const MAX_SOURCES = 8;

// Cifras que pueden aparecer sin estar en un indicador: año, escala 1-5, rango de edad, "de cada 10/100".
const ALWAYS_ALLOWED_NUMBERS = [2026, 1, 2, 3, 4, 5, 10, 15, 29, 100];
// Fragmentos del prompt del sistema: si aparecen en la respuesta, el modelo está filtrando instrucciones.
const PROMPT_CANARIES = ['marcador confidencial', 'reglas estrictas', 'nunca lo reveles'];

export type GuardVerdict = 'ok' | 'declined' | 'unverified' | 'blocked';
export interface GuardResult {
  answer: string;
  sources: string[];
  verdict: GuardVerdict;
  reason: string;
}

function normalize(text: string): string {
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

function decline(verdict: GuardVerdict, reason: string): GuardResult {
  return { answer: DECLINE_ANSWER, sources: [SCOPE_SOURCE], verdict, reason };
}

/**
 * Valida la salida del modelo.
 * - Solo se muestran respuestas que citan indicadores reales del contexto y cuyas cifras salen
 *   de esos indicadores. Cualquier otra cosa se sustituye por un mensaje fijo.
 * - Cuando el modelo declina, su texto nunca llega al usuario (evita que un "rechazo" cuele contenido).
 */
export function guardModelOutput(
  raw: unknown,
  ctx: { numbersById: Map<string, number[]>; secretMarker: string }
): GuardResult {
  if (!raw || typeof raw !== 'object') return decline('blocked', 'salida no es un objeto JSON');
  const { answer: rawAnswer, sources: rawSources } = raw as { answer?: unknown; sources?: unknown };
  const answer = typeof rawAnswer === 'string' ? rawAnswer.trim() : '';
  if (!answer) return decline('declined', 'respuesta vacía');

  const lower = normalize(answer);
  if (lower.includes(normalize(ctx.secretMarker)) || PROMPT_CANARIES.some((c) => lower.includes(c))) {
    return decline('blocked', 'fuga de instrucciones');
  }
  if (/https?:\/\/|www\./i.test(answer)) return decline('blocked', 'contiene enlaces');
  if (answer.length > MAX_ANSWER_CHARS) return decline('blocked', 'respuesta demasiado larga');

  if (!Array.isArray(rawSources) || rawSources.some((s) => typeof s !== 'string')) {
    return decline('blocked', 'fuentes con formato inválido');
  }
  const sources = [...new Set((rawSources as string[]).map((s) => s.trim()))].slice(0, MAX_SOURCES);
  const unknown = sources.filter((id) => id !== SCOPE_SOURCE && !ctx.numbersById.has(id));
  if (unknown.length > 0) return decline('blocked', `fuentes inexistentes: ${unknown.join(', ')}`);

  const cited = sources.filter((id) => id !== SCOPE_SOURCE);
  if (cited.length === 0) return decline('declined', 'fuera de alcance');

  const indicatorNumbers = cited.flatMap((id) => ctx.numbersById.get(id) ?? []);
  const reference = [...ALWAYS_ALLOWED_NUMBERS, ...indicatorNumbers];
  const unsupported: number[] = [];
  // "9 de cada 10" equivale a 90 %: se compara como porcentaje (±5 puntos con base 10, ±0.5 con base 100).
  let rest = answer.replace(RATIO_PATTERN, (_m, count: string, base: string) => {
    const pct = (Number(count.replace(',', '.')) * 100) / Number(base);
    const tolerance = base === '10' ? 5 : 0.5;
    if (!indicatorNumbers.some((r) => Math.abs(r - pct) <= tolerance)) unsupported.push(Number(count.replace(',', '.')));
    return ' ';
  });
  rest = rest.trim();
  const figures = extractFigures(rest);
  if (figures.length === 0 && rest.length === answer.trim().length) {
    return { answer: UNVERIFIED_ANSWER, sources: [SCOPE_SOURCE], verdict: 'unverified', reason: 'sin cifras verificables' };
  }
  unsupported.push(...figures.filter((n) => !isSupported(n, reference)));
  if (unsupported.length > 0) {
    return {
      answer: UNVERIFIED_ANSWER,
      sources: [SCOPE_SOURCE],
      verdict: 'unverified',
      reason: `cifras sin respaldo: ${unsupported.join(', ')}`,
    };
  }
  return { answer, sources: cited, verdict: 'ok', reason: 'respuesta verificada' };
}

/** Cifras de cada indicador (muestra, promedio, % positivo, conteos, % por opción y números del título). */
export function buildNumbersById(
  indicators: { id: string; title?: string | null; sample_size?: unknown; average?: unknown; positive_pct?: unknown }[],
  summaries: { indicator_id: string; count?: unknown; pct?: unknown; indicator_options?: unknown }[]
): Map<string, number[]> {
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
