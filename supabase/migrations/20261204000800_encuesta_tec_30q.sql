-- Reemplaza las encuestas mock (bienestar-juvenil-2026, bienestar-rapida-5q) y sus respuestas
-- por la encuesta oficial Tec 2026 de 30 reactivos (bienestar-30q-2026).

DELETE FROM public.surveys
WHERE id IN ('bienestar-juvenil-2026', 'bienestar-rapida-5q', 'bienestar-tec-30q');

INSERT INTO public.surveys (id, title, description, is_active) VALUES
  (
    'bienestar-30q-2026',
    'Encuesta Bienestar Juvenil Tec 2026',
    'Cuestionario oficial de 30 preguntas para comunidad Tec: bienestar, tecnología, educación, salud, seguridad, igualdad y participación.',
    true
  )
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  is_active = EXCLUDED.is_active;

INSERT INTO public.survey_questions (id, survey_id, indicator_id, prompt, options, sort_order) VALUES
  ('f30_Q_6', 'bienestar-30q-2026', 'Q_6', 'En general, ¿qué tan satisfecha(o) estás con tu vida?', '{"section":"Cómo te sientes","type":"single","options":["Nada satisfecha(o)","Poco satisfecha(o)","Ni satisfecha(o), ni insatisfecha(o)","Algo satisfecha(o)","Muy satisfecha(o)"]}', 1),
  ('f30_Q_8', 'bienestar-30q-2026', 'Q_8', 'En general, ¿qué tan feliz eres?', '{"section":"Cómo te sientes","type":"single","options":["Nada feliz","Poco feliz","Ni feliz, ni infeliz","Algo feliz","Muy feliz"]}', 2),
  ('f30_Q_10', 'bienestar-30q-2026', 'Q_10', '¿Qué tan satisfecha(o) estás con tu vida afectiva o emocional?', '{"section":"Cómo te sientes","type":"single","options":["Nada satisfecha(o)","Poco satisfecha(o)","Ni satisfecha(o), ni insatisfecha(o)","Algo satisfecha(o)","Muy satisfecha(o)"]}', 3),
  ('f30_T_Q_11_4', 'bienestar-30q-2026', 'T_Q_11_4', '¿Con qué frecuencia te sientes triste?', '{"section":"Cómo te sientes","type":"single","options":["Nunca","Pocas veces","Algunas veces","Muchas veces","Siempre"]}', 4),

  ('f30_Q_21', 'bienestar-30q-2026', 'Q_21', '¿Con qué frecuencia te sientes apresurada(o), incluso para hacer las cosas que tienes que hacer?', '{"section":"Tu tiempo y la tecnología","type":"single","options":["Nunca","Casi nunca","A veces","Con cierta frecuencia","Con mucha frecuencia"]}', 5),
  ('f30_T_Q_23_6', 'bienestar-30q-2026', 'T_Q_23_6', 'En los últimos tres meses, ¿con qué frecuencia jugaste videojuegos?', '{"section":"Tu tiempo y la tecnología","type":"single","options":["Nunca","Casi nunca","A veces","Con cierta frecuencia","Con mucha frecuencia"]}', 6),
  ('f30_T_Q_24_4', 'bienestar-30q-2026', 'T_Q_24_4', 'En los últimos tres meses, ¿con qué frecuencia usaste aplicaciones de banca móvil (Banorte, BBVA, Santander, NU, etc.)?', '{"section":"Tu tiempo y la tecnología","type":"single","options":["Nunca","Casi nunca","A veces","Con cierta frecuencia","Con mucha frecuencia"]}', 7),
  ('f30_Q_25', 'bienestar-30q-2026', 'Q_25', '¿Con qué frecuencia utilizas un chatbot de inteligencia artificial como ChatGPT, Copilot o Gemini?', '{"section":"Tu tiempo y la tecnología","type":"single","options":["Nunca","Una vez por semana o con menos frecuencia","Varias veces por semana","Aproximadamente una vez al día","Varias veces al día"]}', 8),
  ('f30_Q_68', 'bienestar-30q-2026', 'Q_68', '¿Cuál de las siguientes redes sociales utilizas con mayor frecuencia para informarte de política y asuntos públicos?', '{"section":"Tu tiempo y la tecnología","type":"single","options":["Facebook","X","Youtube","Instagram","TikTok","Otra red social","No utilizo redes sociales para informarme de política y asuntos públicos"]}', 9),

  ('f30_Q_17', 'bienestar-30q-2026', 'Q_17', 'Para ti, ¿qué importancia tiene hoy la educación superior?', '{"section":"Educación","type":"single","options":["Ninguna importancia","Poca importancia","Algo de importancia","Mucha importancia","Total importancia"]}', 10),
  ('f30_T_Q_18_1', 'bienestar-30q-2026', 'T_Q_18_1', '¿Qué tan importante crees que son las universidades para el desarrollo individual o personal?', '{"section":"Educación","type":"single","options":["Nada importante","Poco importante","Algo importante","Muy importante","Totalmente importante"]}', 11),
  ('f30_T_Q_19_2', 'bienestar-30q-2026', 'T_Q_19_2', '¿Qué tan de acuerdo estás con que la sociedad valora demasiado la educación universitaria en la actualidad?', '{"section":"Educación","type":"single","options":["Muy en desacuerdo","En desacuerdo","Ni de acuerdo, ni en desacuerdo","De acuerdo","Muy de acuerdo"]}', 12),

  ('f30_Q_34', 'bienestar-30q-2026', 'Q_34', '¿Con quién vives?', '{"section":"Tu hogar y tu movilidad","type":"single","options":["Sola(o)","Familiares","Pareja","Amigos o conocidos","Otra persona"]}', 13),
  ('f30_Q_30', 'bienestar-30q-2026', 'Q_30', 'En tu opinión, actualmente, ¿cuál consideras que es el problema más importante en tu familia?', '{"section":"Tu hogar y tu movilidad","type":"single","options":["Los ingresos familiares son insuficientes para cubrir los gastos","Desempleo de algún miembro de la familia","Falta de comunicación o dificultades para convivir","Enfermedades o adicciones de miembros del hogar","Inestabilidad emocional de algún miembro de la familia","Violencia familiar","Otra respuesta","No hay ningún problema, todo está bien"]}', 14),
  ('f30_Q_69', 'bienestar-30q-2026', 'Q_69', '¿Qué medio de transporte usas principalmente para desplazarte a tu trabajo, escuela o actividades diarias?', '{"section":"Tu hogar y tu movilidad","type":"single","options":["Camión/Macrobús","Taxi/Uber","Vehículo particular","Motocicleta","Bicicleta","Tren ligero","Caminando","Mototaxi","Patín o Scooter","Otro medio","No me desplazo"]}', 15),

  ('f30_Q_41', 'bienestar-30q-2026', 'Q_41', 'La salud mental se refiere a tu bienestar emocional (estado de ánimo, tranquilidad, ansiedad, tristeza, estrés). Considerando esto, ¿cómo calificarías tu salud mental?', '{"section":"Salud y hábitos","type":"single","options":["Muy mala","Mala","Ni buena, ni mala","Buena","Muy buena","Prefiero no responder"]}', 16),
  ('f30_Q_39', 'bienestar-30q-2026', 'Q_39', '¿Cuántos días a la semana haces ejercicio o practicas un deporte?', '{"section":"Salud y hábitos","type":"single","options":["1 día a la semana","2 días a la semana","3 días a la semana","4 días a la semana","5 días a la semana","6 días a la semana","7 días a la semana (toda la semana)","Con menos frecuencia","No hago ejercicio"]}', 17),
  ('f30_Q_40', 'bienestar-30q-2026', 'Q_40', '¿Cuántos días a la semana comes sanamente (frutas y verduras) o de forma sana y balanceada?', '{"section":"Salud y hábitos","type":"single","options":["1 día a la semana","2 días a la semana","3 días a la semana","4 días a la semana","5 días a la semana","6 días a la semana","7 días a la semana (toda la semana)","Con menos frecuencia","No acostumbro comer sanamente"]}', 18),

  ('f30_T_Q_43_2', 'bienestar-30q-2026', 'T_Q_43_2', '¿Qué tan seguro consideras que es vivir en tu colonia?', '{"section":"Seguridad en tu colonia","type":"single","options":["Nada seguro","Poco seguro","Ni seguro, ni inseguro","Algo seguro","Muy seguro"]}', 19),
  ('f30_T_Q_44_1', 'bienestar-30q-2026', 'T_Q_44_1', '¿Qué tan grave crees que son en tu colonia los asaltos en la calle y robo (de coches, autopartes, casas)?', '{"section":"Seguridad en tu colonia","type":"single","options":["Nada grave","Poco grave","Ni poco grave, ni algo grave","Algo grave","Muy grave","No hay en mi colonia","Prefiero no responder"]}', 20),
  ('f30_T_Q_44_2', 'bienestar-30q-2026', 'T_Q_44_2', '¿Qué tan grave crees que son en tu colonia el consumo o venta de drogas?', '{"section":"Seguridad en tu colonia","type":"single","options":["Nada grave","Poco grave","Ni poco grave, ni algo grave","Algo grave","Muy grave","No hay en mi colonia","Prefiero no responder"]}', 21),
  ('f30_T_Q_44_3', 'bienestar-30q-2026', 'T_Q_44_3', '¿Qué tan grave crees que son en tu colonia los pleitos y la violencia callejera?', '{"section":"Seguridad en tu colonia","type":"single","options":["Nada grave","Poco grave","Ni poco grave, ni algo grave","Algo grave","Muy grave","No hay en mi colonia","Prefiero no responder"]}', 22),

  ('f30_T_Q_55_3', 'bienestar-30q-2026', 'T_Q_55_3', '¿Qué tan de acuerdo estás con la frase: «En nuestra sociedad las mujeres tienen una situación de desventaja respecto de los hombres»?', '{"section":"Igualdad y justicia","type":"single","options":["Muy en desacuerdo","En desacuerdo","Ni de acuerdo, ni en desacuerdo","De acuerdo","Muy de acuerdo","Prefiero no responder"]}', 23),
  ('f30_T_Q_55_4', 'bienestar-30q-2026', 'T_Q_55_4', '¿Qué tan de acuerdo estás con la frase: «En nuestra sociedad los grupos indígenas están en desventaja con respecto a los demás»?', '{"section":"Igualdad y justicia","type":"single","options":["Muy en desacuerdo","En desacuerdo","Ni de acuerdo, ni en desacuerdo","De acuerdo","Muy de acuerdo","Prefiero no responder"]}', 24),
  ('f30_Q_54', 'bienestar-30q-2026', 'Q_54', '¿Cuál es tu nivel de satisfacción con la igualdad (en general) que existe en la ciudad?', '{"section":"Igualdad y justicia","type":"single","options":["Nada satisfecha(o)","Poco satisfecha(o)","Ni satisfecha(o), ni insatisfecha(o)","Algo satisfecha(o)","Muy satisfecha(o)","Prefiero no responder"]}', 25),

  ('f30_T_Q_65_12', 'bienestar-30q-2026', 'T_Q_65_12', '¿Cuánta confianza tienes en la policía?', '{"section":"Confianza y participación","type":"single","options":["Nada","Poca","Ni algo, ni poca","Algo","Mucha","Prefiero no responder"]}', 26),
  ('f30_T_Q_65_6', 'bienestar-30q-2026', 'T_Q_65_6', '¿Cuánta confianza tienes en el gobierno municipal?', '{"section":"Confianza y participación","type":"single","options":["Nada","Poca","Ni algo, ni poca","Algo","Mucha","Prefiero no responder"]}', 27),
  ('f30_Q_67', 'bienestar-30q-2026', 'Q_67', '¿Con cuál de las siguientes frases te sientes más de acuerdo?', '{"section":"Confianza y participación","type":"single","options":["La democracia es preferible a cualquier otra forma de gobierno","En algunas circunstancias, un gobierno autoritario es preferible a uno democrático","A la gente como uno, nos da lo mismo un régimen democrático que uno no democrático","Prefiero no responder"]}', 28),
  ('f30_T_Q_58_1', 'bienestar-30q-2026', 'T_Q_58_1', '¿Qué tan de acuerdo estás con la afirmación: «Me encuentro satisfecha(o) con el barrio en el que vivo»?', '{"section":"Confianza y participación","type":"single","options":["Muy en desacuerdo","En desacuerdo","Ni de acuerdo, ni en desacuerdo","De acuerdo","Muy de acuerdo"]}', 29),
  ('f30_T_Q_59_3', 'bienestar-30q-2026', 'T_Q_59_3', '¿Estás dispuesta(o) a protestar o manifestarte?', '{"section":"Confianza y participación","type":"single","options":["Sí","No","Prefiero no responder"]}', 30)
ON CONFLICT (id) DO UPDATE SET
  indicator_id = EXCLUDED.indicator_id,
  prompt = EXCLUDED.prompt,
  options = EXCLUDED.options,
  sort_order = EXCLUDED.sort_order;
