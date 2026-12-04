import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';
import type { TabId } from '../theme/colors';

export type IconName = ComponentProps<typeof Ionicons>['name'];

// Contenido de cada pantalla. Separado de la UI: cambiar textos no obliga a tocar componentes.
export type PageId =
  | 'inicio' | 'explorar' | 'indicador' | 'comparar' | 'mapa' | 'asistente'
  | 'participar' | 'encuesta' | 'enviada'
  | 'comunidad' | 'noticias' | 'foro' | 'tema'
  | 'perfil' | 'favoritos' | 'verificacion'
  | 'acerca' | 'metodologia' | 'privacidad' | 'ayuda' | 'admin' | 'donativos';

export type Page = { icon: IconName; title: string; text: string; links?: [label: string, to: PageId][] };

export const pages: Record<PageId, Page> = {
  inicio: { icon: 'home', title: 'Inicio', text: 'Indicadores destacados, encuestas vigentes y noticias recientes.', links: [['Ver indicador destacado', 'indicador'], ['Preguntar al asistente', 'asistente']] },
  explorar: { icon: 'search', title: 'Explorar', text: 'Busca resultados por tema o encuesta.', links: [['Bienestar subjetivo', 'indicador'], ['Comparar A/B', 'comparar']] },
  indicador: { icon: 'bar-chart', title: 'Indicador', text: 'Pregunta, gráfica, fuente y periodo.', links: [['Comparar', 'comparar'], ['Preguntar al asistente', 'asistente']] },
  comparar: { icon: 'git-compare', title: 'Comparar A/B', text: 'Compara AMG 2026 vs. Encuesta Tec o entre grupos.' },
  mapa: { icon: 'map', title: 'Mapa municipal', text: 'Resultados por municipio.' },
  asistente: { icon: 'sparkles', title: 'Asistente', text: 'Pregunta sobre los resultados de la encuesta.' },
  participar: { icon: 'clipboard', title: 'Participar', text: 'Encuestas disponibles, en progreso y completadas.', links: [['Bienestar Juvenil 2026', 'encuesta']] },
  encuesta: { icon: 'create', title: 'Cuestionario', text: 'Responde las preguntas y envía.', links: [['Enviar respuestas', 'enviada']] },
  enviada: { icon: 'checkmark-circle', title: '¡Gracias!', text: 'Tu respuesta fue enviada.' },
  comunidad: { icon: 'people', title: 'Comunidad', text: 'Noticias y foro ciudadano.', links: [['Noticias', 'noticias'], ['Foro', 'foro']] },
  noticias: { icon: 'newspaper', title: 'Noticias', text: 'Enlaces a medios con resumen editorial.', links: [['Conversar en el foro', 'tema']] },
  foro: { icon: 'chatbubbles', title: 'Foro', text: 'Temas de la comunidad.', links: [['¿Cómo mejorar el transporte?', 'tema']] },
  tema: { icon: 'chatbubble', title: 'Tema del foro', text: 'Publicación y respuestas.' },
  perfil: { icon: 'person', title: 'Perfil', text: 'Tus datos, favoritos y participación.', links: [['Favoritos', 'favoritos'], ['Verificación TEC', 'verificacion']] },
  favoritos: { icon: 'star', title: 'Favoritos', text: 'Indicadores y noticias guardadas.' },
  verificacion: { icon: 'school', title: 'Verificación TEC', text: 'Verifica tu correo institucional.' },
  acerca: { icon: 'information-circle', title: 'Acerca de JCV', text: 'Quiénes somos.' },
  metodologia: { icon: 'flask', title: 'Metodología', text: 'Cómo se obtienen los datos.' },
  privacidad: { icon: 'lock-closed', title: 'Privacidad', text: 'Aviso de privacidad.' },
  ayuda: { icon: 'help-circle', title: 'Ayuda', text: 'Preguntas frecuentes.' },
  admin: { icon: 'construct', title: 'Administración', text: 'Solo personal autorizado.' },
  donativos: { icon: 'heart', title: 'Donativos', text: 'Apoya el observatorio ciudadano.' },
};

// BOTTOM TABS: los 5 destinos principales del spec (§5).
export const tabs: { id: TabId; label: string; icon: IconName; activeIcon: IconName }[] = [
  { id: 'inicio', label: 'Inicio', icon: 'home', activeIcon: 'home' },
  { id: 'explorar', label: 'Explorar', icon: 'search', activeIcon: 'search' },
  { id: 'participar', label: 'Participar', icon: 'clipboard', activeIcon: 'clipboard' },
  { id: 'comunidad', label: 'Comunidad', icon: 'people', activeIcon: 'people' },
  { id: 'perfil', label: 'Perfil', icon: 'person', activeIcon: 'person' },
];

// STACK: pantallas que puede apilar cada pestaña (la primera es la raíz).
export const tabStacks: Record<TabId, PageId[]> = {
  inicio: ['inicio', 'indicador', 'comparar', 'mapa', 'asistente'],
  explorar: ['explorar', 'indicador', 'comparar', 'mapa', 'asistente'],
  participar: ['participar', 'encuesta', 'enviada'],
  comunidad: ['comunidad', 'noticias', 'foro', 'tema'],
  perfil: ['perfil', 'favoritos', 'verificacion'],
};

// DRAWER: páginas secundarias (spec §5 «Información» y «Administración»).
export const drawerPages: PageId[] = ['donativos', 'acerca', 'metodologia', 'privacidad', 'ayuda', 'admin'];
