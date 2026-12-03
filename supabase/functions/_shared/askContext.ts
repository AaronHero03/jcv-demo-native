// Contexto que recibe el modelo del Asistente IA (/ask). Código puro, sin APIs de Deno, para poder
// probarlo con Node (tests/ask-context.test.mjs).
//
// Se manda el resultado general de TODOS los indicadores publicados (pregunta completa + opciones),
// una ficha de la encuesta y, solo si se pide, el desglose por grupo de los indicadores relacionados.

// Igual que normalize() de askGuard.ts; se repite para no importar con extensión ".ts" (el typecheck de la
// app incluye tests/*.mjs, que cargan este archivo, y no acepta esas rutas).
function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export const METHODOLOGY_SOURCE = 'DOC-METODOLOGIA';

/** Ficha de la encuesta (evals/corpus/jcv_metodologia_alcance.md). Sus cifras se validan como DOC-METODOLOGIA. */
export const SURVEY_FACTS_TEXT = [
  'Jalisco Cómo Vamos (JCV) es un observatorio ciudadano que mide y evalúa la calidad de vida en el Área Metropolitana de Guadalajara (AMG), Jalisco.',
  'La app presenta la Encuesta Bienestar de Jóvenes AMG 2026.',
  'Levantamiento: del 25 de julio al 24 de agosto de 2026 (julio: 534 cuestionarios, 44.2%; agosto: 673 cuestionarios, 55.8%).',
  'Muestra: 1,207 cuestionarios válidos a jóvenes de 15 a 29 años.',
  'Municipios: Zapopan, Guadalajara, San Pedro Tlaquepaque, Tonalá, Tlajomulco de Zúñiga y El Salto (6 municipios del AMG).',
  'Los resultados son representativos del AMG en conjunto; no se desagregan por municipio porque las muestras municipales no son estadísticamente significativas.',
  'Hay desglose por género (hombre, mujer), grupo de edad (15-19, 20-24 y 25-29 años) y estrato socioeconómico (alto, medio, bajo).',
  'Temas: bienestar (satisfacción con la vida, calidad de vida, felicidad, vida emocional); educación (aprendizaje, seguridad en la escuela, escolaridad); tiempo y rutina (actividades diarias, tiempo libre); trabajo y economía (ingreso familiar, vivienda, familia, uso de IA, futbol y Mundial, drogas, ejercicio); salud y seguridad (alimentación, delitos, denuncias, desapariciones, igualdad, injusticias); participación y entorno (comunidades juveniles, interés en política, redes sociales, transporte); perfil demográfico (municipio, identidad de género, escolaridad, estado civil).',
].join(' ');

const DIMENSION_NAMES: Record<string, string> = {
  bienestar: 'Bienestar',
  educacion: 'Educación',
  tiempo_rutina: 'Tiempo y rutina',
  trabajo_economia: 'Trabajo y economía',
  salud_seguridad: 'Salud y seguridad',
  participacion_entorno: 'Participación y entorno',
  perfil_demografico: 'Perfil demográfico',
};

const FILTER_NAMES: Record<string, string> = { gender: 'Género', age_group: 'Edad', estrato: 'Estrato' };

export type IndicatorRow = {
  id: string;
  dimension_id?: string | null;
  title?: string | null;
  question_text?: string | null;
  sample_size?: unknown;
  average?: unknown;
  positive_pct?: unknown;
};
export type SummaryRow = {
  indicator_id: string;
  filter_type?: string | null;
  filter_value?: string | null;
  count?: unknown;
  pct?: unknown;
  indicator_options?: unknown;
};

function optionOf(row: SummaryRow): { code?: unknown; label?: unknown } | null {
  const option = Array.isArray(row.indicator_options) ? row.indicator_options[0] : row.indicator_options;
  return option && typeof option === 'object' ? (option as { code?: unknown; label?: unknown }) : null;
}

function optionLabel(row: SummaryRow): string {
  const option = optionOf(row);
  const label = typeof option?.label === 'string' ? option.label.trim() : '';
  return label || `Opción ${String(option?.code ?? '?')}`;
}

function num(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** "Nunca: 36.29% (438); Varias veces al día: 12.76% (154)" — compacto para no inflar el contexto. */
function formatResults(rows: SummaryRow[]): string {
  return rows
    .map((row) => {
      const pct = num(row.pct);
      const count = num(row.count);
      return `${optionLabel(row)}: ${pct ?? '?'}%${count === null ? '' : ` (${count})`}`;
    })
    .join('; ');
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k) ?? [];
    list.push(item);
    map.set(k, list);
  }
  return map;
}

/** Objeto que se serializa como CONTEXTO para el modelo. */
export function buildContext(indicators: IndicatorRow[], general: SummaryRow[], breakdown: SummaryRow[] = []) {
  const generalById = groupBy(general, (r) => r.indicator_id);
  const indicadores = indicators.map((ind) => {
    const title = (ind.title ?? '').trim();
    const question = (ind.question_text ?? '').trim();
    const entry: Record<string, unknown> = {
      id: ind.id,
      tema: DIMENSION_NAMES[ind.dimension_id ?? ''] ?? ind.dimension_id ?? undefined,
      titulo: title || undefined,
      // El título a veces es solo un fragmento ("(Como marihuana, cocaína, inhalables)"): la pregunta completa da el sentido.
      pregunta: question && question !== title ? question : undefined,
      muestra: num(ind.sample_size) ?? undefined,
      promedio: num(ind.average) ?? undefined,
      pct_positivo: num(ind.positive_pct) ?? undefined,
    };
    const rows = generalById.get(ind.id);
    if (rows?.length) entry.resultados = formatResults(rows);
    return entry;
  });

  const context: Record<string, unknown> = {
    ficha: { fuente: METHODOLOGY_SOURCE, texto: SURVEY_FACTS_TEXT },
    indicadores,
  };
  if (breakdown.length > 0) {
    const groups = groupBy(breakdown, (r) => `${r.indicator_id}|${r.filter_type ?? ''}|${r.filter_value ?? ''}`);
    context.desglose = [...groups.values()].map((rows) => {
      const first = rows[0];
      const type = FILTER_NAMES[first.filter_type ?? ''] ?? first.filter_type ?? '';
      return { id: first.indicator_id, grupo: `${type}: ${first.filter_value ?? ''}`, resultados: formatResults(rows) };
    });
  }
  return context;
}

// Palabras que no ayudan a elegir indicador (incluye las de grupo: "mujeres", "edad"... piden desglose, no tema).
const STOPWORDS = new Set([
  'que', 'tan', 'los', 'las', 'del', 'con', 'por', 'para', 'una', 'uno', 'unos', 'como', 'cual', 'cuales', 'cuanto',
  'cuantos', 'cuantas', 'son', 'esta', 'estan', 'hay', 'mas', 'muy', 'sus', 'ese', 'esa', 'eso', 'entre', 'sobre',
  'jovenes', 'joven', 'porcentaje', 'encuesta', 'tienen', 'sienten', 'siente', 'dime', 'quiero', 'saber', 'segun',
  'hombres', 'hombre', 'mujeres', 'mujer', 'genero', 'sexo', 'edad', 'edades', 'anos', 'estrato', 'estratos',
  'chicos', 'chicas', 'nivel', 'socioeconomico', 'grupo', 'grupos', 'compara', 'comparan', 'diferencia', 'cambia',
  'menos', 'mayor', 'menor', 'mayores', 'menores', 'ricos', 'pobres', 'alto', 'medio', 'bajo', 'the',
]);

// Sinónimos coloquiales → palabras que sí aparecen en las preguntas u opciones de la encuesta.
const SYNONYMS: Array<[string, string[]]> = [
  ['rob', ['delito', 'victima', 'criminal']],
  ['asalt', ['delito', 'victima', 'criminal']],
  ['crimen', ['delito', 'criminal']],
  ['insegur', ['delito', 'criminal', 'segur', 'amenaz']],
  ['violen', ['violencia', 'delito', 'criminal']],
  ['denunc', ['denuncia']],
  ['droga', ['drogas', 'consum']],
  ['marihu', ['drogas']],
  ['dinero', ['ingreso', 'alcanza']],
  ['econom', ['ingreso', 'alcanza']],
  ['pobre', ['ingreso', 'alcanza']],
  ['mental', ['afectiva', 'emocional', 'feliz', 'contigo']],
  ['emocio', ['afectiva', 'emocional']],
  ['depres', ['afectiva', 'emocional', 'feliz']],
  ['ansied', ['afectiva', 'emocional', 'apresurado']],
  ['estres', ['apresurado', 'afectiva']],
  ['felic', ['feliz']],
  ['movil', ['transporte']],
  ['mueve', ['transporte']],
  ['mover', ['transporte']],
  ['camion', ['transporte']],
  ['traslad', ['transporte', 'minutos']],
  ['ia', ['chatbot', 'inteligencia']],
  ['chatgp', ['chatbot']],
  ['intelig', ['chatbot']],
  ['gobier', ['politica', 'asuntos publicos']],
  ['vota', ['politica']],
  ['casa', ['vivienda', 'casa']],
  ['hogar', ['hogar', 'vivienda']],
  ['deport', ['ejercicio', 'deporte']],
  ['gym', ['ejercicio']],
  ['comida', ['comes', 'sana']],
  ['aliment', ['comes', 'sana']],
  ['estudi', ['escuela', 'escolaridad', 'aprend']],
  ['escuel', ['escuela', 'escolar']],
  ['mundia', ['mundial', 'partido']],
  ['ocio', ['tiempo libre']],
  ['aburr', ['tiempo libre', 'no sabes']],
  ['redes', ['redes sociales']],
  ['discrim', ['igualdad', 'injusticia']],
  ['desapar', ['desaparecido']],
];

function questionTerms(question: string): string[] {
  const terms = new Set<string>();
  for (const word of normalize(question).split(/[^a-z0-9]+/)) {
    const synonyms = SYNONYMS.filter(([key]) => (key.length <= 2 ? word === key : word.startsWith(key)));
    if (word.length < 3 && synonyms.length === 0) continue;
    if (STOPWORDS.has(word)) continue;
    if (word.length >= 3) terms.add(word.length > 5 ? word.slice(0, 5) : word); // raíz: "seguros" ~ "seguridad"
    for (const [, extra] of synonyms) for (const term of extra) terms.add(term);
  }
  return [...terms];
}

/** Indicadores ordenados por relación con la pregunta (título, pregunta completa, tema y opciones). */
export function rankIndicators(question: string, indicators: IndicatorRow[], general: SummaryRow[]): string[] {
  const terms = questionTerms(question);
  const labelsById = groupBy(general, (r) => r.indicator_id);
  const ranked = indicators
    .map((ind) => {
      const labels = (labelsById.get(ind.id) ?? []).map(optionLabel).join(' ');
      const hay = normalize(
        `${ind.id} ${ind.title ?? ''} ${ind.question_text ?? ''} ${DIMENSION_NAMES[ind.dimension_id ?? ''] ?? ''} ${labels}`
      );
      return { id: ind.id, score: terms.filter((t) => hay.includes(t)).length };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.id);
  // Sin coincidencias ("¿las mujeres están mejor que los hombres?"): bienestar general.
  return ranked.length > 0 ? ranked : ['Q_6', 'Q_8', 'Q_7'].filter((id) => indicators.some((i) => i.id === id));
}
