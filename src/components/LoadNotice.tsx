import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';

/**
 * Estado de carga, vacío o error con el mismo diseño en toda la app.
 * - Sin `error` ni `text`: "Cargando…" con indicador.
 * - Con `error`: mensaje y botón "Reintentar" si hay `retry`.
 * - Con `text`: aviso informativo.
 */
export default function LoadNotice({ error, retry, text }: { error?: string; retry?: () => void; text?: string }) {
  const loading = !error && !text;
  return (
    <View style={styles.wrap}>
      <View style={[styles.card, error ? styles.cardError : null]}>
        {loading ? (
          <ActivityIndicator color={colors.navy} accessibilityLabel="Cargando" />
        ) : (
          <Ionicons
            name={error ? 'warning' : 'information-circle'}
            size={28}
            color={error ? colors.orange : colors.navy}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        )}
        <Text accessibilityLiveRegion="polite" style={styles.text}>{error || text || 'Cargando…'}</Text>
        {error && retry ? (
          <Pressable accessibilityRole="button" onPress={retry} style={styles.retry}>
            <Text style={styles.retryText}>Reintentar</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 16 },
  card: {
    padding: 20,
    gap: 10,
    borderRadius: 18,
    alignItems: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardError: { borderColor: '#F4C7C3', backgroundColor: '#FFFBFA' },
  emoji: { fontSize: 26 },
  text: { color: colors.navy, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  retry: { marginTop: 4, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.navy },
  retryText: { color: colors.white, fontWeight: '700' },
});
