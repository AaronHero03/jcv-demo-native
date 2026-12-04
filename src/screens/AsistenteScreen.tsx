import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRoute, type NavigationProp, type ParamListBase, type RouteProp } from '@react-navigation/native';
import { useAppState } from '../context/AppStateContext';
import { indicators } from '../data/indicators';
import { isSupabaseConfigured } from '../lib/supabase';
import { resetToWelcome } from '../navigation/resetToWelcome';
import { askAssistant, MAX_QUESTION_LENGTH, messageForAskError } from '../services/askClient';
import { colors, tabTheme, type TabId } from '../theme/colors';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  sources?: string[];
}

const SUGGESTIONS = [
  '¿Qué porcentaje de jóvenes está satisfecho con su vida?',
  '¿Cómo se compara la felicidad entre hombres y mujeres?',
  '¿Cuántos jóvenes se sienten seguros en su escuela?',
  '¿Qué tan satisfechos están con lo que aprenden en la escuela?',
];

const HIDDEN_SOURCES = new Set(['DOC-ALCANCE']);

const DOC_SOURCE_LABELS: Record<string, string> = {
  'DOC-METODOLOGIA': 'Ficha metodológica AMG 2026',
};

const INDICATOR_TITLES = new Map(indicators.map((ind) => [ind.id, ind.title]));

function visibleSourceLabels(sources?: string[]): string[] {
  if (!sources?.length) return [];
  const labels = sources
    .filter((id) => !HIDDEN_SOURCES.has(id.toUpperCase()))
    .map((id) => DOC_SOURCE_LABELS[id] ?? INDICATOR_TITLES.get(id) ?? id);
  return Array.from(new Set(labels));
}

let messageCounter = 0;
const nextId = () => `m${Date.now()}-${messageCounter++}`;

/**
 * Asistente IA (Fase 2 · Genaro).
 *
 * Seguridad T6: TODA respuesta del modelo se muestra solo dentro de <Text> como texto plano.
 * No se usa WebView, no se interpreta HTML/Markdown y no se abren links automáticamente
 * (las fuentes son identificadores del corpus, no URLs).
 * Privacidad T7: la conversación vive solo en memoria de esta pantalla; no se guarda en el dispositivo.
 */
export default function AsistenteScreen() {
  const route = useRoute<RouteProp<ParamListBase>>();
  const params = route.params as { tab?: TabId; question?: string } | undefined;
  const tab = (params?.tab ?? 'inicio') as TabId;
  const initialQuestion = typeof params?.question === 'string' ? params.question.slice(0, MAX_QUESTION_LENGTH) : '';
  const theme = tabTheme[tab];
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const { userMode } = useAppState();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState(initialQuestion);

  // Si se abre de nuevo con otra pregunta de ejemplo, se precarga (no se envía sola).
  useEffect(() => {
    if (initialQuestion) setInput(initialQuestion);
  }, [initialQuestion]);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const trimmed = input.trim();
  const tooLong = trimmed.length > MAX_QUESTION_LENGTH;
  const canSend = trimmed.length > 0 && !tooLong && !sending;

  const send = async () => {
    if (!canSend) return;
    const question = trimmed;
    setInput('');
    setSending(true);
    setMessages((prev) => [...prev, { id: nextId(), role: 'user', text: question }]);
    try {
      const { answer, sources } = await askAssistant(question);
      setMessages((prev) => [...prev, { id: nextId(), role: 'assistant', text: answer, sources }]);
    } catch (error) {
      setMessages((prev) => [...prev, { id: nextId(), role: 'error', text: messageForAskError(error) }]);
    } finally {
      setSending(false);
    }
  };

  // El asistente consume cuota de IA: requiere una sesión real (el servidor también lo exige).
  if (isSupabaseConfigured && userMode !== 'user') {
    return (
      <View style={[styles.screen, styles.gate]}>
        <View style={[styles.intro, { borderColor: theme.color }]}>
          <View style={styles.titleRow}>
            <Ionicons name="sparkles" size={18} color={colors.navy} />
            <Text style={styles.introTitle}>Asistente de datos JCV</Text>
          </View>
          <Text style={styles.introText}>
            Inicia sesión para preguntarle al asistente sobre la encuesta Bienestar de Jóvenes AMG 2026.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => resetToWelcome(navigation)}
            style={[styles.gateBtn, { backgroundColor: colors.navy }]}
          >
            <Text style={styles.gateBtnText}>Iniciar sesión</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <ScrollView
        ref={scrollRef}
        style={styles.flex}
        contentContainerStyle={styles.content}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.intro, { borderColor: theme.color }]}>
          <View style={styles.titleRow}>
            <Ionicons name="sparkles" size={18} color={colors.navy} />
            <Text style={styles.introTitle}>Asistente de datos JCV</Text>
          </View>
          <Text style={styles.introText}>
            Responde preguntas sobre la encuesta Bienestar de Jóvenes AMG 2026 citando sus fuentes. Si algo está fuera
            de la encuesta, te lo dirá.
          </Text>
          <View style={styles.privacyRow}>
            <Ionicons name="lock-closed" size={13} color={colors.muted} />
            <Text style={styles.privacy}>
              No escribas datos personales. Tus preguntas no se guardan en el teléfono.
            </Text>
          </View>
        </View>

        {messages.length === 0 && (
          <View style={styles.suggestions}>
            <Text style={styles.suggestionsTitle}>Prueba con:</Text>
            {SUGGESTIONS.map((s) => (
              <Pressable key={s} onPress={() => setInput(s)} style={styles.suggestion} accessibilityRole="button">
                <Text style={styles.suggestionText}>{s}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {messages.map((m) => {
          const sourceLabels = m.role === 'assistant' ? visibleSourceLabels(m.sources) : [];
          return (
            <View
              key={m.id}
              style={[
                styles.bubble,
                m.role === 'user' && [styles.userBubble, { backgroundColor: colors.navy }],
                m.role === 'assistant' && styles.assistantBubble,
                m.role === 'error' && styles.errorBubble,
              ]}
            >
              {/* Texto plano siempre: selectable para copiar, sin enlaces automáticos (T6). */}
              {m.role === 'error' ? (
                <View style={styles.errorRow}>
                  <Ionicons name="warning" size={16} color={colors.orange} style={{ marginTop: 2 }} />
                  <Text selectable style={[styles.bubbleText, styles.flexText]}>{m.text}</Text>
                </View>
              ) : (
                <Text selectable style={[styles.bubbleText, m.role === 'user' && styles.userText]}>
                  {m.text}
                </Text>
              )}
              {sourceLabels.length > 0 && (
                <Text style={styles.sources}>Fuentes: {sourceLabels.join(' · ')}</Text>
              )}
            </View>
          );
        })}

        {sending && (
          <View style={[styles.bubble, styles.assistantBubble, styles.typing]}>
            <ActivityIndicator size="small" color={colors.navy} />
            <Text style={styles.bubbleText}>Consultando la encuesta…</Text>
          </View>
        )}
      </ScrollView>

      <View style={styles.composer}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Escribe tu pregunta sobre la encuesta…"
          placeholderTextColor={colors.muted}
          style={styles.input}
          multiline
          maxLength={MAX_QUESTION_LENGTH + 50}
          editable={!sending}
          accessibilityLabel="Pregunta para el asistente"
        />
        <View style={styles.composerRow}>
          <Text style={[styles.counter, tooLong && styles.counterError]}>
            {trimmed.length}/{MAX_QUESTION_LENGTH}
            {tooLong ? ' · demasiado larga' : ''}
          </Text>
          <Pressable
            onPress={send}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSend }}
            style={[styles.sendButton, { backgroundColor: canSend ? colors.navy : colors.border }]}
          >
            <Text style={[styles.sendText, !canSend && { color: colors.muted }]}>Enviar</Text>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  gate: { padding: 16 },
  gateBtn: { marginTop: 8, minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  gateBtnText: { color: colors.white, fontWeight: '800', fontSize: 15 },
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { padding: 16, gap: 10, paddingBottom: 24 },
  intro: { padding: 14, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderLeftWidth: 5, gap: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  introTitle: { fontSize: 16, fontWeight: '800', color: colors.navy },
  introText: { fontSize: 13, color: colors.navy, lineHeight: 19 },
  privacyRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  privacy: { flex: 1, fontSize: 12, color: colors.muted, fontWeight: '600' },
  errorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  flexText: { flex: 1 },
  suggestions: { gap: 8 },
  suggestionsTitle: { fontSize: 12, fontWeight: '800', color: colors.muted, textTransform: 'uppercase' },
  suggestion: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  suggestionText: { fontSize: 13, color: colors.navy, fontWeight: '600' },
  bubble: { maxWidth: '88%', padding: 12, borderRadius: 16, gap: 6 },
  userBubble: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 4,
  },
  errorBubble: { alignSelf: 'flex-start', backgroundColor: '#FFF6E5', borderWidth: 1, borderColor: colors.orange },
  typing: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bubbleText: { fontSize: 14, color: colors.navy, lineHeight: 20 },
  userText: { color: colors.white },
  sources: { fontSize: 11, color: colors.muted, fontWeight: '700' },
  composer: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 8,
  },
  input: {
    minHeight: 44,
    maxHeight: 120,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    fontSize: 15,
    color: colors.navy,
  },
  composerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  counter: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  counterError: { color: colors.darkPink },
  sendButton: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12 },
  sendText: { fontSize: 14, fontWeight: '800', color: colors.white },
});
