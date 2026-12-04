import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useNavigation, type NavigationProp, type ParamListBase } from '@react-navigation/native';
import { tabStacks } from '../data/pages';
import type { TabId } from '../theme/colors';

/** Abre el asistente desde cualquier pestaña (en su propia pila si la tiene; si no, en Inicio). */
export function useOpenAssistant(tab: TabId) {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  return (question?: string) => {
    if (tabStacks[tab].includes('asistente')) {
      navigation.navigate('asistente', { tab, question });
    } else {
      navigation.navigate('inicioTab', { screen: 'asistente', params: { tab: 'inicio', question } });
    }
  };
}

/** Botón del encabezado: el asistente siempre a un toque, sin buscarlo al final de la pantalla. */
export default function AskAssistantButton({ tab, color }: { tab: TabId; color: string }) {
  const openAssistant = useOpenAssistant(tab);
  return (
    <Pressable
      onPress={() => openAssistant()}
      accessibilityRole="button"
      accessibilityLabel="Preguntar al asistente de IA"
      hitSlop={12}
      style={[styles.pill, { borderColor: color }]}
    >
      <Ionicons name="sparkles" size={14} color={color} />
      <Text style={[styles.text, { color }]}>IA</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginRight: 4 },
  text: { fontSize: 14, fontWeight: '800' },
});
