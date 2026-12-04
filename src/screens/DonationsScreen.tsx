import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { openBrowserAsync } from 'expo-web-browser';
import LoadNotice from '../components/LoadNotice';
import Hero from '../components/Hero';
import { useAppState } from '../context/AppStateContext';
import { useFocusedData } from '../hooks/useFocusedData';
import { confirmOnDevice } from '../lib/deviceConfirmation';
import { database, messageOf, supabase } from '../lib/supabase';
import { colors } from '../theme/colors';

const statusLabel: Record<string,string> = { pending: 'Pendiente', succeeded: 'Confirmado', failed: 'No completado' };
const statusColor: Record<string,{ bg: string; fg: string }> = {
  pending: { bg: '#FFF4D6', fg: '#8A5A00' }, succeeded: { bg: '#EAF6EE', fg: '#1E6B40' }, failed: { bg: '#FEF3F2', fg: '#B42318' },
};
// Aviso visible mientras Stripe opere con llaves de prueba (se desactiva con EXPO_PUBLIC_STRIPE_MODE=live).
const stripeTestMode = process.env.EXPO_PUBLIC_STRIPE_MODE !== 'live';
const presets = [30, 50, 100, 500];

export default function DonationsScreen() {
  const { userId } = useAppState();
  return <ScrollView contentContainerStyle={styles.content}>
    <Hero page={{ icon: 'heart', title: 'Donativos', text: 'Apoya las encuestas y el análisis ciudadano independiente en Jalisco.' }}
      color={colors.navy} ink={colors.white} />
    {userId && supabase ? <Checkout key={userId} userId={userId} /> :
      <LoadNotice text={supabase ? 'Inicia sesión para donar y consultar tus donativos.' : 'Vista previa. El pago se habilita al conectar Supabase y Stripe.'} />}
  </ScrollView>;
}

function Checkout({ userId }: { userId: string }) {
  const [amountText, setAmountText] = useState('50');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const attempt = useRef<{ amount: number; id: string } | null>(null);
  const history = useFocusedData(useCallback(async () => {
    const { data, error } = await database().from('donations').select('id,amount_mxn,status,created_at')
      .eq('user_id', userId).order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  }, [userId]));
  const refresh = history.refresh;
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => listener.remove();
  }, [refresh]);

  const start = async () => {
    if (busyRef.current) return;
    const amount = Number(amountText);
    if (!/^\d+$/.test(amountText) || !Number.isSafeInteger(amount) || amount < 10 || amount > 999999) {
      setMessage('Elige un monto entero entre $10 y $999,999 MXN.'); return;
    }
    busyRef.current = true; setBusy(true); setMessage('');
    try {
      await confirmOnDevice('Confirmar donativo de $' + amount + ' MXN');
      if (attempt.current?.amount !== amount) attempt.current = { amount, id: randomUUID() };
      const { data, error } = await database().functions.invoke('create-checkout-session', {
        body: { amount_mxn: amount, request_id: attempt.current.id },
      });
      if (error) throw error;
      if (typeof data?.url !== 'string' || new URL(data.url).origin !== 'https://checkout.stripe.com') {
        throw new Error('No se recibió un enlace válido de Stripe Checkout.');
      }
      await openBrowserAsync(data.url);
      attempt.current = null;
      setMessage('Consulta el historial para ver la confirmación de Stripe.');
    } catch (e) { setMessage(messageOf(e)); }
    finally { refresh(); busyRef.current = false; setBusy(false); }
  };

  return <>
    <View style={styles.card}>
      {stripeTestMode ? (
        <View style={styles.testBanner}>
          <Ionicons name="flask" size={18} color={colors.navy} style={{ marginTop: 1 }} />
          <Text style={styles.testText}>
            Modo de prueba de Stripe: no se realizan cargos reales. Usa la tarjeta 4242 4242 4242 4242, cualquier fecha futura y cualquier CVC.
          </Text>
        </View>
      ) : null}
      <Text style={styles.heading}>Monto en pesos mexicanos</Text>
      <View style={styles.row}>{presets.map(n =>
        <Pressable key={n} disabled={busy} accessibilityRole="button" onPress={() => setAmountText(String(n))}
          style={[styles.pill, amountText === String(n) && styles.selected]}>
          <Text style={styles.label}>${n}</Text>
        </Pressable>)}</View>
      <TextInput accessibilityLabel="Monto en pesos mexicanos" keyboardType="number-pad" value={amountText}
        editable={!busy} onChangeText={(t) => setAmountText(t.replace(/[^\d]/g, ''))} maxLength={6} style={styles.input} />
      <Text style={styles.hint}>Pago seguro en Stripe Checkout. Confirmarás con tu huella, rostro o PIN.</Text>
      <Pressable accessibilityRole="button" disabled={busy} onPress={start} style={styles.button}>
        <Text style={styles.action}>{busy ? 'Abriendo…' : `Donar $${amountText || '0'} MXN`}</Text>
      </Pressable>
      {message ? <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text> : null}
    </View>
    <View style={styles.card}>
      <Text style={styles.heading}>Mis donativos</Text>
      <Pressable accessibilityRole="button" onPress={refresh}><Text style={styles.link}>↻ Actualizar historial</Text></Pressable>
      {!history.data ? <LoadNotice error={history.error} retry={refresh} /> :
        history.data.length === 0 ? <Text style={styles.hint}>Todavía no tienes donativos.</Text> : history.data.map(row => {
          const tone = statusColor[row.status] ?? statusColor.pending;
          return (
            <View key={row.id} style={styles.historyRow}>
              <View>
                <Text style={styles.amount}>${row.amount_mxn} MXN</Text>
                <Text style={styles.hint}>{new Date(row.created_at).toLocaleDateString('es-MX')}</Text>
              </View>
              <View style={[styles.status, { backgroundColor: tone.bg }]}>
                <Text style={[styles.statusText, { color: tone.fg }]}>{statusLabel[row.status] || row.status}</Text>
              </View>
            </View>
          );
        })}
    </View>
  </>;
}
const styles = StyleSheet.create({
  content: { padding: 16, gap: 14 },
  card: { padding: 16, gap: 12, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  heading: { color: colors.navy, fontSize: 17, fontWeight: '800' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  label: { fontWeight: '700', color: colors.navy, fontSize: 15 },
  link: { fontWeight: '700', color: colors.navy },
  pill: { backgroundColor: colors.background, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  selected: { backgroundColor: colors.yellow, borderColor: colors.yellow },
  input: { padding: 12, borderColor: colors.border, borderWidth: 1, borderRadius: 12, fontSize: 18, fontWeight: '700', color: colors.navy, backgroundColor: colors.background },
  button: { alignItems: 'center', justifyContent: 'center', minHeight: 50, borderRadius: 14, backgroundColor: colors.navy },
  action: { color: colors.white, fontWeight: '800', fontSize: 16 },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  message: { color: colors.navy, fontWeight: '600' },
  testBanner: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 12, borderRadius: 12, backgroundColor: '#EEF4FB', borderWidth: 1, borderColor: '#C9DAF0' },
  testText: { flex: 1, color: colors.navy, fontSize: 13, lineHeight: 18 },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  amount: { color: colors.navy, fontWeight: '800', fontSize: 15 },
  status: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  statusText: { fontSize: 12, fontWeight: '800' },
});
