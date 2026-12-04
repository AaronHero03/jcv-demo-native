// Respuestas de una encuesta: clave = id de la variable (igual que en el libro de códigos), valor = texto elegido.
export type SurveyAnswers = Record<string, string>;

export interface SurveyItem {
  id: string;
  label: string;
}

interface BaseQuestion {
  id: string;
  prompt: string;
  /** Texto de apoyo opcional bajo la pregunta. */
  hint?: string;
  /** Sección (paso) del cuestionario. Si la encuesta no usa secciones, se muestra todo en una página. */
  section?: string;
  /** Pregunta condicional: solo se muestra (y se envía) si regresa true. */
  visibleWhen?: { key: string; op: 'eq' | 'ne'; value: string };
}

/** Opción única. `compact` muestra las opciones como fichas en renglón (para listas cortas o numéricas). */
export interface SingleQuestion extends BaseQuestion {
  type: 'single';
  options: string[];
  compact?: boolean;
}

/** Opción múltiple: cada inciso se guarda como "Sí" / "No" con su propio id (como en la base original). */
export interface MultiQuestion extends BaseQuestion {
  type: 'multi';
  items: SurveyItem[];
  noneLabel: string;
}

/** Batería con la misma escala de 5 puntos para varios incisos. Cada inciso se guarda con su propio id. */
export interface GridQuestion extends BaseQuestion {
  type: 'grid';
  scale: string[];
  items: SurveyItem[];
}

export type SurveyQuestion = SingleQuestion | MultiQuestion | GridQuestion;

export interface Survey {
  id: string;
  title: string;
  description: string;
  period: string;
  estimatedMinutes: number;
  questions: SurveyQuestion[];
}

/** Ids bajo los que se guardan las respuestas de una pregunta. */
export function answerKeys(q: SurveyQuestion): string[] {
  return q.type === 'single' ? [q.id] : q.items.map((item) => item.id);
}

export function isQuestionVisible(q: SurveyQuestion, answers: SurveyAnswers): boolean {
  const rule = q.visibleWhen;
  if (!rule) return true;
  const value = answers[rule.key];
  return value !== undefined && (rule.op === 'eq' ? value === rule.value : value !== rule.value);
}

export function isQuestionAnswered(q: SurveyQuestion, answers: SurveyAnswers): boolean {
  const choices = q.type === 'single' ? q.options : q.type === 'grid' ? q.scale : ['Sí', 'No'];
  return answerKeys(q).every((key) => choices.includes(answers[key]));
}

const SATISFACCION = ['Nada satisfecha(o)', 'Poco satisfecha(o)', 'Ni satisfecha(o), ni insatisfecha(o)', 'Algo satisfecha(o)', 'Muy satisfecha(o)'];
const FRECUENCIA = ['Nunca', 'Pocas veces', 'Algunas veces', 'Muchas veces', 'Siempre'];
const FRECUENCIA_5 = ['Nunca', 'Casi nunca', 'A veces', 'Con cierta frecuencia', 'Con mucha frecuencia'];
const ACUERDO = ['Muy en desacuerdo', 'En desacuerdo', 'Ni de acuerdo, ni en desacuerdo', 'De acuerdo', 'Muy de acuerdo'];
const GRAVEDAD = ['Nada grave', 'Poco grave', 'Ni poco grave, ni algo grave', 'Algo grave', 'Muy grave', 'No hay en mi colonia'];
const CONFIANZA = ['Nada', 'Poca', 'Ni algo, ni poca', 'Algo', 'Mucha'];
const DIAS_SEMANA = [
  '1 día a la semana',
  '2 días a la semana',
  '3 días a la semana',
  '4 días a la semana',
  '5 días a la semana',
  '6 días a la semana',
  '7 días a la semana (toda la semana)',
  'Con menos frecuencia',
];
const NO_RESPONDER = 'Prefiero no responder';

// Encuesta oficial de 30 preguntas (docs/preguntas_bienestar_juvenil_2026.csv).
// El orden de opciones conserva los códigos 1..N del diccionario AMG 2026 para la agregación en vivo.
const tec30Questions: SurveyQuestion[] = [
  // 1 · Cómo te sientes
  { id: 'f30_Q_6', section: 'Cómo te sientes', type: 'single', prompt: 'En general, ¿qué tan satisfecha(o) estás con tu vida?', options: SATISFACCION },
  { id: 'f30_Q_8', section: 'Cómo te sientes', type: 'single', prompt: 'En general, ¿qué tan feliz eres?', options: ['Nada feliz', 'Poco feliz', 'Ni feliz, ni infeliz', 'Algo feliz', 'Muy feliz'] },
  { id: 'f30_Q_10', section: 'Cómo te sientes', type: 'single', prompt: '¿Qué tan satisfecha(o) estás con tu vida afectiva o emocional?', options: SATISFACCION },
  { id: 'f30_T_Q_11_4', section: 'Cómo te sientes', type: 'single', prompt: '¿Con qué frecuencia te sientes triste?', options: FRECUENCIA },

  // 2 · Tu tiempo y la tecnología
  { id: 'f30_Q_21', section: 'Tu tiempo y la tecnología', type: 'single', prompt: '¿Con qué frecuencia te sientes apresurada(o), incluso para hacer las cosas que tienes que hacer?', options: FRECUENCIA_5 },
  { id: 'f30_T_Q_23_6', section: 'Tu tiempo y la tecnología', type: 'single', prompt: 'En los últimos tres meses, ¿con qué frecuencia jugaste videojuegos?', options: FRECUENCIA_5 },
  { id: 'f30_T_Q_24_4', section: 'Tu tiempo y la tecnología', type: 'single', prompt: 'En los últimos tres meses, ¿con qué frecuencia usaste aplicaciones de banca móvil (Banorte, BBVA, Santander, NU, etc.)?', options: FRECUENCIA_5 },
  { id: 'f30_Q_25', section: 'Tu tiempo y la tecnología', type: 'single', prompt: '¿Con qué frecuencia utilizas un chatbot de inteligencia artificial como ChatGPT, Copilot o Gemini?', options: ['Nunca', 'Una vez por semana o con menos frecuencia', 'Varias veces por semana', 'Aproximadamente una vez al día', 'Varias veces al día'] },
  { id: 'f30_Q_68', section: 'Tu tiempo y la tecnología', type: 'single', prompt: '¿Cuál de las siguientes redes sociales utilizas con mayor frecuencia para informarte de política y asuntos públicos?', options: ['Facebook', 'X', 'Youtube', 'Instagram', 'TikTok', 'Otra red social', 'No utilizo redes sociales para informarme de política y asuntos públicos'] },

  // 3 · Educación
  { id: 'f30_Q_17', section: 'Educación', type: 'single', prompt: 'Para ti, ¿qué importancia tiene hoy la educación superior?', options: ['Ninguna importancia', 'Poca importancia', 'Algo de importancia', 'Mucha importancia', 'Total importancia'] },
  { id: 'f30_T_Q_18_1', section: 'Educación', type: 'single', prompt: '¿Qué tan importante crees que son las universidades para el desarrollo individual o personal?', options: ['Nada importante', 'Poco importante', 'Algo importante', 'Muy importante', 'Totalmente importante'] },
  { id: 'f30_T_Q_19_2', section: 'Educación', type: 'single', prompt: '¿Qué tan de acuerdo estás con que la sociedad valora demasiado la educación universitaria en la actualidad?', options: ACUERDO },

  // 4 · Tu hogar y tu movilidad
  { id: 'f30_Q_34', section: 'Tu hogar y tu movilidad', type: 'single', prompt: '¿Con quién vives?', options: ['Sola(o)', 'Familiares', 'Pareja', 'Amigos o conocidos', 'Otra persona'] },
  { id: 'f30_Q_30', section: 'Tu hogar y tu movilidad', type: 'single', prompt: 'En tu opinión, actualmente, ¿cuál consideras que es el problema más importante en tu familia?', options: ['Los ingresos familiares son insuficientes para cubrir los gastos', 'Desempleo de algún miembro de la familia', 'Falta de comunicación o dificultades para convivir', 'Enfermedades o adicciones de miembros del hogar', 'Inestabilidad emocional de algún miembro de la familia', 'Violencia familiar', 'Otra respuesta', 'No hay ningún problema, todo está bien'] },
  { id: 'f30_Q_69', section: 'Tu hogar y tu movilidad', type: 'single', prompt: '¿Qué medio de transporte usas principalmente para desplazarte a tu trabajo, escuela o actividades diarias?', options: ['Camión/Macrobús', 'Taxi/Uber', 'Vehículo particular', 'Motocicleta', 'Bicicleta', 'Tren ligero', 'Caminando', 'Mototaxi', 'Patín o Scooter', 'Otro medio', 'No me desplazo'] },

  // 5 · Salud y hábitos
  { id: 'f30_Q_41', section: 'Salud y hábitos', type: 'single', prompt: 'La salud mental se refiere a tu bienestar emocional (estado de ánimo, tranquilidad, ansiedad, tristeza, estrés). Considerando esto, ¿cómo calificarías tu salud mental?', options: ['Muy mala', 'Mala', 'Ni buena, ni mala', 'Buena', 'Muy buena', NO_RESPONDER] },
  { id: 'f30_Q_39', section: 'Salud y hábitos', type: 'single', prompt: '¿Cuántos días a la semana haces ejercicio o practicas un deporte?', options: [...DIAS_SEMANA, 'No hago ejercicio'] },
  { id: 'f30_Q_40', section: 'Salud y hábitos', type: 'single', prompt: '¿Cuántos días a la semana comes sanamente (frutas y verduras) o de forma sana y balanceada?', options: [...DIAS_SEMANA, 'No acostumbro comer sanamente'] },

  // 6 · Seguridad en tu colonia
  { id: 'f30_T_Q_43_2', section: 'Seguridad en tu colonia', type: 'single', prompt: '¿Qué tan seguro consideras que es vivir en tu colonia?', options: ['Nada seguro', 'Poco seguro', 'Ni seguro, ni inseguro', 'Algo seguro', 'Muy seguro'] },
  { id: 'f30_T_Q_44_1', section: 'Seguridad en tu colonia', type: 'single', prompt: '¿Qué tan grave crees que son en tu colonia los asaltos en la calle y robo (de coches, autopartes, casas)?', options: [...GRAVEDAD, NO_RESPONDER] },
  { id: 'f30_T_Q_44_2', section: 'Seguridad en tu colonia', type: 'single', prompt: '¿Qué tan grave crees que son en tu colonia el consumo o venta de drogas?', options: [...GRAVEDAD, NO_RESPONDER] },
  { id: 'f30_T_Q_44_3', section: 'Seguridad en tu colonia', type: 'single', prompt: '¿Qué tan grave crees que son en tu colonia los pleitos y la violencia callejera?', options: [...GRAVEDAD, NO_RESPONDER] },

  // 7 · Igualdad y justicia
  { id: 'f30_T_Q_55_3', section: 'Igualdad y justicia', type: 'single', prompt: '¿Qué tan de acuerdo estás con la frase: «En nuestra sociedad las mujeres tienen una situación de desventaja respecto de los hombres»?', options: [...ACUERDO, NO_RESPONDER] },
  { id: 'f30_T_Q_55_4', section: 'Igualdad y justicia', type: 'single', prompt: '¿Qué tan de acuerdo estás con la frase: «En nuestra sociedad los grupos indígenas están en desventaja con respecto a los demás»?', options: [...ACUERDO, NO_RESPONDER] },
  { id: 'f30_Q_54', section: 'Igualdad y justicia', type: 'single', prompt: '¿Cuál es tu nivel de satisfacción con la igualdad (en general) que existe en la ciudad?', options: [...SATISFACCION, NO_RESPONDER] },

  // 8 · Confianza y participación
  { id: 'f30_T_Q_65_12', section: 'Confianza y participación', type: 'single', prompt: '¿Cuánta confianza tienes en la policía?', options: [...CONFIANZA, NO_RESPONDER] },
  { id: 'f30_T_Q_65_6', section: 'Confianza y participación', type: 'single', prompt: '¿Cuánta confianza tienes en el gobierno municipal?', options: [...CONFIANZA, NO_RESPONDER] },
  { id: 'f30_Q_67', section: 'Confianza y participación', type: 'single', prompt: '¿Con cuál de las siguientes frases te sientes más de acuerdo?', options: ['La democracia es preferible a cualquier otra forma de gobierno', 'En algunas circunstancias, un gobierno autoritario es preferible a uno democrático', 'A la gente como uno, nos da lo mismo un régimen democrático que uno no democrático', NO_RESPONDER] },
  { id: 'f30_T_Q_58_1', section: 'Confianza y participación', type: 'single', prompt: '¿Qué tan de acuerdo estás con la afirmación: «Me encuentro satisfecha(o) con el barrio en el que vivo»?', options: ACUERDO },
  { id: 'f30_T_Q_59_3', section: 'Confianza y participación', type: 'single', prompt: '¿Estás dispuesta(o) a protestar o manifestarte?', options: ['Sí', 'No', NO_RESPONDER] },
];

export const surveys: Survey[] = [
  {
    id: 'bienestar-30q-2026',
    title: 'Encuesta Bienestar Juvenil Tec 2026',
    description: 'Cuestionario oficial de 30 preguntas para comunidad Tec: bienestar, tecnología, educación, salud, seguridad, igualdad y participación.',
    period: 'Tec 2026',
    estimatedMinutes: 8,
    questions: tec30Questions,
  },
];

export function getSurveyById(id?: string): Survey {
  return surveys.find((s) => s.id === id) ?? surveys[0];
}
