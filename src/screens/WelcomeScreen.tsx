import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation, type ParamListBase } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MIN_PASSWORD_LENGTH, useAppState } from '../context/AppStateContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { colors } from '../theme/colors';

const dots = [colors.brightYellow, colors.orange, colors.pink, colors.green, colors.yellow];

export default function WelcomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ParamListBase>>();
  const {
    loginAsGuest, loginAsUser, signInWithPassword, signUpWithPassword, requestPasswordReset, confirmPasswordReset,
    authLoading, userMode, userId,
  } = useAppState();

  const [showAuthForm, setShowAuthForm] = useState(false);
  const [isRegister, setIsRegister] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Recuperación con código: 'idle' → formulario normal; 'code' → código + nueva contraseña.
  const [resetStep, setResetStep] = useState<'idle' | 'code'>('idle');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Si ya hay una sesión guardada de forma segura, entra directo a la app
  // (no durante la recuperación: el código abre sesión antes de guardar la contraseña nueva).
  useEffect(() => {
    if (resetStep === 'idle' && !submitting && isSupabaseConfigured && !authLoading && userMode === 'user' && userId) {
      navigation.replace('Main');
    }
  }, [authLoading, userMode, userId, navigation, resetStep, submitting]);

  const handleGuest = () => {
    loginAsGuest();
    navigation.replace('Main');
  };

  const handleUser = () => {
    if (!isSupabaseConfigured) {
      loginAsUser('ciudadano@jalisco.mx');
      navigation.replace('Main');
      return;
    }
    setShowAuthForm(true);
    setErrorMsg(null);
  };

  const handleAuthSubmit = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    const res = isRegister
      ? await signUpWithPassword(email, password, { firstName, lastName, phone })
      : await signInWithPassword(email, password);
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Error de autenticación.');
      return;
    }
    if (res.needsConfirmation) {
      setIsRegister(false);
      setPassword('');
      setInfoMsg('Te enviamos un correo de confirmación. Abre el enlace y después inicia sesión.');
      return;
    }
    navigation.replace('Main');
  };

  const handleReset = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    const res = await requestPasswordReset(email);
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'No se pudo enviar el código.');
      return;
    }
    setResetCode('');
    setNewPassword('');
    setResetStep('code');
    setInfoMsg('Si el correo está registrado, te llegará un código. Escríbelo aquí con tu nueva contraseña.');
  };

  const handleConfirmReset = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    const res = await confirmPasswordReset(email, resetCode, newPassword);
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'No se pudo cambiar la contraseña.');
      return;
    }
    setResetStep('idle');
    setNewPassword('');
    setPassword('');
    navigation.replace('Main');
  };

  const cancelReset = () => {
    setResetStep('idle');
    setResetCode('');
    setNewPassword('');
    setErrorMsg(null);
    setInfoMsg(null);
  };

  if (isSupabaseConfigured && authLoading) {
    return (
      <SafeAreaView style={[styles.screen, { alignItems: 'center' }]}>
        <ActivityIndicator color={colors.yellow} size="large" accessibilityLabel="Cargando sesión" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.dots}>
        {dots.map((c) => (
          <View key={c} style={[styles.dot, { backgroundColor: c }]} />
        ))}
      </View>
      <Text style={styles.eyebrow}>JALISCO CÓMO VAMOS</Text>
      <Text style={styles.title}>Datos para entender cómo vivimos.</Text>

      {showAuthForm && resetStep === 'code' ? (
        <View style={styles.form}>
          <Text style={styles.formTitle}>Crear nueva contraseña</Text>
          <Text style={styles.legal}>Código enviado a {email.trim().toLowerCase()}. Revisa también tu carpeta de spam.</Text>
          <TextInput
            value={resetCode}
            onChangeText={(t) => setResetCode(t.replace(/\D/g, ''))}
            placeholder="Código del correo"
            placeholderTextColor="rgba(255,255,255,0.55)"
            accessibilityLabel="Código de recuperación"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={10}
            style={styles.input}
          />
          <TextInput
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder={`Nueva contraseña (mín. ${MIN_PASSWORD_LENGTH}, letras y números)`}
            placeholderTextColor="rgba(255,255,255,0.55)"
            accessibilityLabel="Nueva contraseña"
            autoComplete="new-password"
            textContentType="newPassword"
            secureTextEntry
            style={styles.input}
          />
          {errorMsg && <Text accessibilityLiveRegion="polite" style={styles.errorText}>{errorMsg}</Text>}
          {infoMsg && <Text accessibilityLiveRegion="polite" style={styles.infoText}>{infoMsg}</Text>}
          <Pressable
            style={[styles.button, { backgroundColor: colors.yellow }]}
            onPress={handleConfirmReset}
            disabled={submitting}
            accessibilityRole="button"
          >
            {submitting ? (
              <ActivityIndicator color={colors.navy} />
            ) : (
              <Text style={styles.buttonText}>Guardar y entrar</Text>
            )}
          </Pressable>
          <Pressable onPress={handleReset} disabled={submitting} style={styles.switchBtn} accessibilityRole="button">
            <Text style={styles.switchText}>Reenviar código</Text>
          </Pressable>
          <Pressable onPress={cancelReset} disabled={submitting} style={styles.switchBtn} accessibilityRole="button">
            <Text style={styles.switchText}>Volver a iniciar sesión</Text>
          </Pressable>
        </View>
      ) : showAuthForm ? (
        <View style={styles.form}>
          {isRegister && (
            <>
              <TextInput
                value={firstName}
                onChangeText={setFirstName}
                placeholder="Nombres"
                placeholderTextColor="rgba(255,255,255,0.55)"
                autoCapitalize="words"
                maxLength={80}
                style={styles.input}
              />
              <TextInput
                value={lastName}
                onChangeText={setLastName}
                placeholder="Apellidos"
                placeholderTextColor="rgba(255,255,255,0.55)"
                autoCapitalize="words"
                maxLength={80}
                style={styles.input}
              />
              <TextInput
                value={phone}
                onChangeText={setPhone}
                placeholder="Teléfono (10 dígitos)"
                placeholderTextColor="rgba(255,255,255,0.55)"
                keyboardType="phone-pad"
                maxLength={16}
                style={styles.input}
              />
            </>
          )}
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Correo electrónico"
            placeholderTextColor="rgba(255,255,255,0.55)"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            accessibilityLabel="Correo electrónico"
            keyboardType="email-address"
            style={styles.input}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder={isRegister ? `Contraseña (mín. ${MIN_PASSWORD_LENGTH}, letras y números)` : 'Contraseña'}
            placeholderTextColor="rgba(255,255,255,0.55)"
            accessibilityLabel="Contraseña"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            textContentType={isRegister ? 'newPassword' : 'password'}
            secureTextEntry
            style={styles.input}
          />
          {errorMsg && <Text accessibilityLiveRegion="polite" style={styles.errorText}>{errorMsg}</Text>}
          {infoMsg && <Text accessibilityLiveRegion="polite" style={styles.infoText}>{infoMsg}</Text>}
          {isRegister && (
            <Text style={styles.legal}>
              Al crear tu cuenta aceptas el Aviso de Privacidad de Jalisco Cómo Vamos (menú ☰ → Privacidad).
            </Text>
          )}
          <Pressable
            style={[styles.button, { backgroundColor: colors.yellow }]}
            onPress={handleAuthSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color={colors.navy} />
            ) : (
              <Text style={styles.buttonText}>{isRegister ? 'Crear cuenta' : 'Entrar'}</Text>
            )}
          </Pressable>
          {!isRegister && isSupabaseConfigured && (
            <Pressable onPress={handleReset} disabled={submitting} style={styles.switchBtn} accessibilityRole="button">
              <Text style={styles.switchText}>¿Olvidaste tu contraseña?</Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => { setIsRegister((prev) => !prev); setErrorMsg(null); setInfoMsg(null); }}
            style={styles.switchBtn}
            accessibilityRole="button"
          >
            <Text style={styles.switchText}>
              {isRegister ? '¿Ya tienes cuenta? Inicia sesión' : '¿No tienes cuenta? Regístrate'}
            </Text>
          </Pressable>
          <Pressable onPress={() => setShowAuthForm(false)} style={styles.switchBtn}>
            <Text style={styles.switchText}>Volver</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <Pressable style={[styles.button, { backgroundColor: colors.yellow }]} onPress={handleGuest}>
            <Text style={styles.buttonText}>Explorar sin cuenta</Text>
          </Pressable>
          <Pressable style={[styles.button, styles.outline]} onPress={handleUser}>
            <Text style={[styles.buttonText, { color: colors.white }]}>Iniciar sesión</Text>
          </Pressable>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: 26, backgroundColor: colors.navy },
  dots: { flexDirection: 'row', gap: 10, marginBottom: 26 },
  dot: { width: 16, height: 16, borderRadius: 8 },
  eyebrow: { color: '#83DED4', fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: colors.white, fontSize: 34, fontWeight: '800', marginTop: 8, marginBottom: 30 },
  button: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  outline: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' },
  buttonText: { color: colors.navy, fontSize: 16, fontWeight: '700' },
  form: { gap: 10 },
  formTitle: { color: colors.white, fontSize: 18, fontWeight: '800' },
  input: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    paddingHorizontal: 14,
    color: colors.white,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  errorText: { color: colors.brightYellow, fontSize: 13, fontWeight: '700' },
  infoText: { color: '#83DED4', fontSize: 13, fontWeight: '700', lineHeight: 18 },
  legal: { color: 'rgba(255,255,255,0.7)', fontSize: 12, lineHeight: 16 },
  switchBtn: { alignItems: 'center', paddingVertical: 6 },
  switchText: { color: '#83DED4', fontSize: 13, fontWeight: '700' },
});
