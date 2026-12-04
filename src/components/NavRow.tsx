import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { IconName } from '../data/pages';
import { colors } from '../theme/colors';

// Botón que lleva a otra pantalla (hace push en el stack).
export default function NavRow({ icon, label, tint, onPress }: { icon: IconName; label: string; tint: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { borderColor: tint, transform: [{ scale: 0.98 }] }]}>
      <View style={[styles.iconBox, { backgroundColor: `${tint}22` }]}>
        <Ionicons name={icon} size={20} color={tint === colors.yellow || tint === colors.green ? colors.navy : tint} />
      </View>
      <Text style={styles.label}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  iconBox: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.navy },
});
