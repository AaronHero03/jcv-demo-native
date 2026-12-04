import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation, type ParamListBase } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Hero from '../components/Hero';
import NavRow from '../components/NavRow';
import { useAppState } from '../context/AppStateContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { confirmAction, resetToWelcome } from '../navigation/resetToWelcome';
import { colors, tabTheme } from '../theme/colors';

export default function ProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ParamListBase>>();
  const {
    userMode, userEmail, userFirstName, userRole, isTecVerified, favoriteIds, completedSurveyIds,
    refreshProfile, deleteAccount, logout,
  } = useAppState();
  const theme = tabTheme.perfil;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const isUser = userMode === 'user';

  // Al volver a Perfil se actualiza el rol (p. ej. después de confirmar el correo @tec.mx).
  useFocusEffect(useCallback(() => {
    if (isUser) void refreshProfile().catch(() => undefined);
    // refreshProfile cambia de identidad en cada render; basta con refrescar al enfocar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isUser]));

  const roleIcon = userRole === 'admin' ? 'shield-checkmark' : isTecVerified ? 'school' : 'person';
  const roleLabel = userRole === 'admin' ? 'Administración' : isTecVerified ? 'Comunidad Tec verificada' : 'Cuenta ciudadana';

  const handleLogout = async () => {
    setBusy(true);
    try {
      await logout();
      resetToWelcome(navigation);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    const first = await confirmAction(
      'Eliminar mi cuenta',
      'Se borrarán tu perfil, tus favoritos y tus respuestas de encuestas. Tus publicaciones del foro y donativos se conservan de forma anónima. Esta acción no se puede deshacer.',
      'Continuar'
    );
    if (!first) return;
    const second = await confirmAction('¿Seguro?', 'Confirma que quieres eliminar tu cuenta definitivamente.', 'Eliminar');
    if (!second) return;
    setBusy(true);
    setMessage(null);
    const res = await deleteAccount();
    setBusy(false);
    if (!res.ok) {
      setMessage(res.error ?? 'No se pudo eliminar la cuenta.');
      return;
    }
    resetToWelcome(navigation);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Hero
        page={{
          icon: 'person',
          title: isUser ? (userFirstName ? `Hola, ${userFirstName}` : 'Mi perfil') : 'Invitado',
          text: isUser && userEmail ? userEmail : 'Explora los datos sin cuenta. Inicia sesión para guardar favoritos y participar.',
        }}
        color={theme.color}
        ink={theme.ink}
      />

      {isUser && (
        <View style={styles.badge} accessibilityRole="text">
          <Ionicons name={roleIcon} size={15} color={colors.navy} />
          <Text style={styles.badgeText}>{roleLabel}</Text>
        </View>
      )}

      <View style={styles.statsRow}>
        <View style={styles.statCard} accessible accessibilityLabel={`${favoriteIds.length} favoritos`}>
          <Text style={styles.statValue}>{favoriteIds.length}</Text>
          <Text style={styles.statLabel}>Favoritos</Text>
        </View>
        <View style={styles.statCard} accessible accessibilityLabel={`${completedSurveyIds.length} encuestas respondidas`}>
          <Text style={styles.statValue}>{completedSurveyIds.length}</Text>
          <Text style={styles.statLabel}>Encuestas</Text>
        </View>
      </View>

      <View style={styles.links}>
        <NavRow
          icon="star"
          label="Mis favoritos"
          tint={theme.color}
          onPress={() => navigation.push('favoritos', { tab: 'perfil' })}
        />
        <NavRow
          icon="school"
          label={isTecVerified ? 'Verificación Tec (completada)' : 'Verificación Tec'}
          tint={theme.color}
          onPress={() => navigation.push('verificacion', { tab: 'perfil' })}
        />
      </View>

      {message && <Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text>}

      {isUser ? (
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" disabled={busy} onPress={handleLogout} style={styles.secondaryBtn}>
            <Text style={styles.secondaryText}>Cerrar sesión</Text>
          </Pressable>
          {isSupabaseConfigured && (
            <Pressable accessibilityRole="button" disabled={busy} onPress={handleDelete} style={styles.dangerBtn}>
              {busy ? <ActivityIndicator color="#B42318" /> : <Text style={styles.dangerText}>Eliminar mi cuenta</Text>}
            </Pressable>
          )}
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => resetToWelcome(navigation)} style={[styles.primaryBtn, { backgroundColor: theme.color }]}>
          <Text style={[styles.primaryText, { color: theme.ink }]}>Iniciar sesión o crear cuenta</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  badgeText: { fontSize: 13, fontWeight: '800', color: colors.navy },
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: {
    flex: 1,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    gap: 4,
  },
  statValue: { fontSize: 26, fontWeight: '800', color: colors.navy },
  statLabel: { fontSize: 13, fontWeight: '700', color: colors.muted },
  links: { gap: 10 },
  actions: { gap: 10, marginTop: 8 },
  primaryBtn: { minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  primaryText: { fontSize: 15, fontWeight: '800' },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryText: { fontSize: 15, fontWeight: '700', color: colors.navy },
  dangerBtn: {
    minHeight: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#F4C7C3',
    backgroundColor: '#FEF3F2',
  },
  dangerText: { fontSize: 15, fontWeight: '700', color: '#B42318' },
  error: { color: '#B42318', fontWeight: '700' },
});
