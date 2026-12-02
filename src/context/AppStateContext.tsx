import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { clearStoredAuthTokens, isSupabaseConfigured, supabase } from '../lib/supabase';
import { loadCompletions } from '../lib/surveyCatalog';
import type { FavoriteItemType, UserRole } from '../types/database';

export interface ForumReply {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface AuthResult {
  ok: boolean;
  error?: string;
  /** El registro se creó, pero Supabase pide confirmar el correo antes de iniciar sesión. */
  needsConfirmation?: boolean;
}

export const MIN_PASSWORD_LENGTH = 8;

/** Traduce los mensajes de Supabase Auth a español sin exponer detalles internos. */
export function authErrorMessage(message?: string): string {
  const m = (message ?? '').toLowerCase();
  if (m.includes('invalid login')) return 'Correo o contraseña incorrectos.';
  if (m.includes('email not confirmed')) return 'Confirma tu correo con el enlace que te enviamos antes de entrar.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Ya existe una cuenta con ese correo.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Demasiados intentos. Espera unos minutos.';
  if (m.includes('expired') || (m.includes('invalid') && m.includes('token')) || m.includes('otp')) {
    return 'El código no es válido o ya expiró. Pide uno nuevo.';
  }
  if (m.includes('different from the old')) return 'La nueva contraseña debe ser distinta a la anterior.';
  if (m.includes('password')) return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres, con letras y números.`;
  if (m.includes('network') || m.includes('fetch')) return 'Sin conexión. Revisa tu internet.';
  return 'No se pudo completar la operación. Inténtalo de nuevo.';
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validatePassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres, con letras y números.`;
  }
  return null;
}

export interface SignUpDetails {
  firstName?: string;
  lastName?: string;
  phone?: string;
}

export interface AppStateContextValue {
  // Sesión (Supabase Auth con respaldo de modo invitado)
  userMode: 'guest' | 'user';
  userId: string | null;
  userEmail: string | null;
  userFirstName: string | null;
  userRole: UserRole;
  isAdmin: boolean;
  isTecVerified: boolean;
  authLoading: boolean;
  loginAsGuest: () => void;
  loginAsUser: (email?: string) => void;
  signInWithPassword: (email: string, password: string) => Promise<AuthResult>;
  signUpWithPassword: (email: string, password: string, details?: SignUpDetails) => Promise<AuthResult>;
  verifyTecEmail: (email: string) => boolean;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  /** Cambia la contraseña con el código de recuperación que llega por correo. */
  confirmPasswordReset: (email: string, code: string, newPassword: string) => Promise<AuthResult>;
  refreshProfile: () => Promise<void>;
  deleteAccount: () => Promise<AuthResult>;
  logout: () => Promise<void> | void;

  // Favoritos (IDs reales de indicadores o noticias)
  favoriteIds: string[];
  toggleFavorite: (id: string, itemType?: FavoriteItemType) => void;
  isFavorite: (id: string) => boolean;

  // Encuestas
  completedSurveyIds: string[];
  surveyAnswers: Record<string, Record<string, string>>;
  submitSurvey: (surveyId: string, answers: Record<string, string>) => void;
  refreshCompletions: () => Promise<void>;

  // Foro (respuestas agregadas durante la sesión)
  forumRepliesByTopic: Record<string, ForumReply[]>;
  addForumReply: (topicId: string, author: string, text: string) => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

/**
 * Proveedor de estado global con Supabase Auth (expo-secure-store) y respaldo en memoria.
 */
export function AppStateProvider({ children }: { children: ReactNode }) {
  const [userMode, setUserMode] = useState<'guest' | 'user'>('guest');
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userFirstName, setUserFirstName] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<UserRole>('user');
  const [isTecVerified, setIsTecVerified] = useState(false);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [completedSurveyIds, setCompletedSurveyIds] = useState<string[]>([]);
  const [surveyAnswers, setSurveyAnswers] = useState<Record<string, Record<string, string>>>({});
  const [forumRepliesByTopic, setForumRepliesByTopic] = useState<Record<string, ForumReply[]>>({});

  const loadUserRemoteData = async (uid: string, fallbackFirstName?: string | null) => {
    if (!supabase) return;

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, is_tec_verified, first_name')
      .eq('id', uid)
      .maybeSingle();

    if (profile) {
      setUserRole((profile.role as UserRole) ?? 'user');
      setIsTecVerified(Boolean(profile.is_tec_verified));
      const profileName = typeof profile.first_name === 'string' ? profile.first_name.trim() : '';
      setUserFirstName(profileName || fallbackFirstName?.trim() || null);
    } else {
      // El rol solo lo decide el servidor (correo confirmado); sin perfil se trata como usuario normal.
      setUserRole('user');
      setIsTecVerified(false);
      setUserFirstName(fallbackFirstName?.trim() || null);
    }

    const { data: favs } = await supabase
      .from('favorites')
      .select('item_id')
      .eq('user_id', uid);

    if (favs) {
      setFavoriteIds(favs.map((f) => String(f.item_id)));
    }

    try {
      setCompletedSurveyIds(await loadCompletions(uid));
    } catch {
      // Sin conexión se conserva lo que ya se conocía en esta sesión.
    }
  };

  useEffect(() => {
    if (!supabase) {
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const session = data.session;
      if (session?.user) {
        const metaName = typeof session.user.user_metadata?.first_name === 'string'
          ? session.user.user_metadata.first_name
          : null;
        setUserMode('user');
        setUserId(session.user.id);
        setUserEmail(session.user.email ?? null);
        loadUserRemoteData(session.user.id, metaName);
      }
      setAuthLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        const metaName = typeof session.user.user_metadata?.first_name === 'string'
          ? session.user.user_metadata.first_name
          : null;
        setUserMode('user');
        setUserId(session.user.id);
        setUserEmail(session.user.email ?? null);
        loadUserRemoteData(session.user.id, metaName);
      } else {
        setUserMode('guest');
        setUserId(null);
        setUserEmail(null);
        setUserFirstName(null);
        setUserRole('user');
        setIsTecVerified(false);
        setFavoriteIds([]);
        setCompletedSurveyIds([]);
      }
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const loginAsGuest = () => {
    setUserMode('guest');
    setUserId(null);
    setUserEmail(null);
    setUserFirstName(null);
    setUserRole('user');
    setIsTecVerified(false);
  };

  const loginAsUser = (email = 'ciudadano@jalisco.mx') => {
    setUserMode('user');
    setUserEmail(email);
  };

  const signInWithPassword = async (email: string, password: string): Promise<AuthResult> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(cleanEmail) || !password) {
      return { ok: false, error: 'Ingresa un correo válido y tu contraseña.' };
    }
    if (!supabase) {
      loginAsUser(cleanEmail);
      return { ok: true };
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error || !data.user) {
      return { ok: false, error: authErrorMessage(error?.message) };
    }
    const metaName = typeof data.user.user_metadata?.first_name === 'string'
      ? data.user.user_metadata.first_name
      : null;
    setUserMode('user');
    setUserId(data.user.id);
    setUserEmail(data.user.email ?? cleanEmail);
    await loadUserRemoteData(data.user.id, metaName);
    return { ok: true };
  };

  const signUpWithPassword = async (
    email: string,
    password: string,
    details?: SignUpDetails
  ): Promise<AuthResult> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanFirstName = details?.firstName?.trim().replace(/[\u0000-\u001F\u007F]/g, '') ?? '';
    const cleanLastName = details?.lastName?.trim().replace(/[\u0000-\u001F\u007F]/g, '') ?? '';
    const cleanPhone = details?.phone?.replace(/[\s()-]/g, '').trim() ?? '';

    if (details) {
      if (!cleanFirstName || cleanFirstName.length > 80) {
        return { ok: false, error: 'Ingresa tu(s) nombre(s).' };
      }
      if (!cleanLastName || cleanLastName.length > 80) {
        return { ok: false, error: 'Ingresa tus apellidos.' };
      }
      if (!/^\+?\d{7,15}$/.test(cleanPhone)) {
        return { ok: false, error: 'Ingresa un teléfono válido (7 a 15 dígitos).' };
      }
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      return { ok: false, error: 'Ingresa un correo electrónico válido.' };
    }
    const passwordError = validatePassword(password);
    if (passwordError) {
      return { ok: false, error: passwordError };
    }
    if (!supabase) {
      if (cleanFirstName) setUserFirstName(cleanFirstName);
      loginAsUser(cleanEmail);
      return { ok: true };
    }
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          first_name: cleanFirstName || undefined,
          last_name: cleanLastName || undefined,
          phone: cleanPhone || undefined,
        },
      },
    });
    if (error) {
      return { ok: false, error: authErrorMessage(error.message) };
    }
    if (cleanFirstName) {
      setUserFirstName(cleanFirstName);
    }
    // El perfil (nombre, teléfono y rol) lo crea el trigger de la base de datos a partir de los metadatos.
    if (!data.session) {
      return { ok: true, needsConfirmation: true };
    }
    return { ok: true };
  };

  const verifyTecEmail = (email: string): boolean => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed.endsWith('@tec.mx') || trimmed.length <= '@tec.mx'.length) {
      return false;
    }
    setUserMode('user');
    setUserEmail(trimmed);
    setUserRole((prev) => (prev === 'admin' ? 'admin' : 'tec_verified'));
    setIsTecVerified(true);
    return true;
  };

  const requestPasswordReset = async (email: string): Promise<AuthResult> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      return { ok: false, error: 'Escribe tu correo para enviarte el código de recuperación.' };
    }
    if (!supabase) {
      return { ok: false, error: 'La recuperación de contraseña requiere conexión con el servidor.' };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
    // Por privacidad no se revela si el correo existe.
    if (error && !error.message.toLowerCase().includes('not found')) {
      return { ok: false, error: authErrorMessage(error.message) };
    }
    return { ok: true };
  };

  const confirmPasswordReset = async (email: string, code: string, newPassword: string): Promise<AuthResult> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.replace(/\s/g, '');
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      return { ok: false, error: 'Escribe el correo al que llegó el código.' };
    }
    if (!/^\d{6,10}$/.test(cleanCode)) {
      return { ok: false, error: 'Escribe el código numérico que llegó a tu correo.' };
    }
    const passwordError = validatePassword(newPassword);
    if (passwordError) return { ok: false, error: passwordError };
    if (!supabase) {
      return { ok: false, error: 'La recuperación de contraseña requiere conexión con el servidor.' };
    }
    const { error: otpError } = await supabase.auth.verifyOtp({ email: cleanEmail, token: cleanCode, type: 'recovery' });
    if (otpError) return { ok: false, error: authErrorMessage(otpError.message) };
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
    if (updateError) {
      // Sin contraseña nueva no se deja la sesión de recuperación abierta.
      await logout();
      return { ok: false, error: authErrorMessage(updateError.message) };
    }
    return { ok: true };
  };

  const refreshProfile = async () => {
    if (supabase && userId) {
      await loadUserRemoteData(userId, userFirstName);
    }
  };

  const refreshCompletions = async () => {
    if (supabase && userId) {
      setCompletedSurveyIds(await loadCompletions(userId));
    }
  };

  const deleteAccount = async (): Promise<AuthResult> => {
    if (!supabase || !userId) {
      await logout();
      return { ok: true };
    }
    const { error } = await supabase.functions.invoke('delete-account', { body: {} });
    if (error) {
      return { ok: false, error: 'No se pudo eliminar la cuenta. Revisa tu conexión e inténtalo de nuevo.' };
    }
    await logout();
    return { ok: true };
  };

  const logout = async () => {
    if (supabase) {
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch {
        // Ignoramos errores de red; borramos el almacenamiento local abajo.
      }
      await clearStoredAuthTokens();
    }
    setUserMode('guest');
    setUserId(null);
    setUserEmail(null);
    setUserFirstName(null);
    setUserRole('user');
    setIsTecVerified(false);
    setFavoriteIds([]);
    setCompletedSurveyIds([]);
    setSurveyAnswers({});
    setForumRepliesByTopic({});
  };

  const toggleFavorite = (id: string, itemType: FavoriteItemType = 'indicator') => {
    const exists = favoriteIds.includes(id);
    setFavoriteIds((prev) => (exists ? prev.filter((item) => item !== id) : [...prev, id]));

    if (supabase && userId) {
      if (exists) {
        void supabase
          .from('favorites')
          .delete()
          .eq('user_id', userId)
          .eq('item_id', id)
          .then(({ error }) => {
            if (error) {
              console.warn('[favorites] Error al eliminar:', error.message);
              setFavoriteIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
            }
          });
      } else {
        void supabase
          .from('favorites')
          .insert({
            user_id: userId,
            item_id: id,
            item_type: itemType,
          })
          .then(({ error }) => {
            if (error && error.code !== '23505') {
              console.warn('[favorites] Error al guardar:', error.message);
              setFavoriteIds((prev) => prev.filter((item) => item !== id));
            }
          });
      }
    }
  };

  const isFavorite = (id: string) => favoriteIds.includes(id);

  const submitSurvey = (surveyId: string, answers: Record<string, string>) => {
    setSurveyAnswers((prev) => ({ ...prev, [surveyId]: answers }));
    setCompletedSurveyIds((prev) => (prev.includes(surveyId) ? prev : [...prev, surveyId]));
  };

  const addForumReply = (topicId: string, author: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const reply: ForumReply = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      author: author.trim() || 'Ciudadano',
      text: trimmed,
      createdAt: 'Justo ahora',
    };
    setForumRepliesByTopic((prev) => ({
      ...prev,
      [topicId]: [...(prev[topicId] ?? []), reply],
    }));
  };

  return (
    <AppStateContext.Provider
      value={{
        userMode,
        userId,
        userEmail,
        userFirstName,
        userRole,
        isAdmin: userRole === 'admin',
        isTecVerified,
        authLoading,
        loginAsGuest,
        loginAsUser,
        signInWithPassword,
        signUpWithPassword,
        verifyTecEmail,
        requestPasswordReset,
        confirmPasswordReset,
        refreshProfile,
        deleteAccount,
        logout,
        favoriteIds,
        toggleFavorite,
        isFavorite,
        completedSurveyIds,
        surveyAnswers,
        submitSurvey,
        refreshCompletions,
        forumRepliesByTopic,
        addForumReply,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

/**
 * Hook para acceder al estado global de la aplicación.
 */
export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState debe usarse dentro de AppStateProvider');
  }
  return ctx;
}
