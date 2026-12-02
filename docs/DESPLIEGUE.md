# Guía de despliegue y verificación — Jalisco Cómo Vamos

Esta guía deja la app funcionando de punta a punta: **Supabase** (base de datos, cuentas y Edge Functions), **Stripe** en modo prueba (donativos), **Gemini** (asistente) y el **APK** con EAS.

> **Regla de oro de secretos:** solo `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` y `EXPO_PUBLIC_STRIPE_MODE` van en la app. `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET` viven **solo** como secretos de Supabase. Nunca se suben a Git.

---

## 0. Cuentas que necesita el equipo (todas gratuitas)

| Servicio | Para qué | Dónde |
| :-- | :-- | :-- |
| Supabase | Base de datos, login, Edge Functions | supabase.com → New project (región `us-east-1` o la más cercana) |
| Stripe | Donativos de prueba (sin cobros reales) | stripe.com → crear cuenta. **No hace falta activarla**: el modo prueba funciona de inmediato |
| Google AI Studio | Llave de Gemini para el asistente | aistudio.google.com → Get API key |
| Expo | Compilar el APK en la nube | expo.dev → Sign up |

---

## 1. Verificación local (opcional, recomendada antes de desplegar)

Requiere Docker Desktop encendido.

```powershell
npx supabase start          # levanta Postgres, Auth, correo de prueba (Mailpit) y Functions
npx supabase db reset       # aplica TODAS las migraciones de supabase/migrations
npx supabase status         # muestra API URL, anon key y la URL de Mailpit
```

Crea `.env.local` con la `API URL` (`http://127.0.0.1:54321`) y la `anon key` que imprime `status`. `http://` solo se acepta en desarrollo.

Para las funciones locales crea `supabase/functions/.env` (ignorado por Git):

```
GEMINI_API_KEY=...
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

```powershell
npx supabase functions serve --env-file supabase/functions/.env
npx expo start --web        # o escanea el QR con Expo Go (en el teléfono usa la IP de tu PC en lugar de 127.0.0.1)
```

Los correos de confirmación llegan a Mailpit (URL que muestra `supabase status`).

---

## 2. Proyecto de Supabase en la nube

El equipo ya tiene el proyecto **`qapbuyxcscminorcqlyw`** (`https://qapbuyxcscminorcqlyw.supabase.co`). Al 1 de diciembre de 2026 estaba activo, con `/ask` desplegada (versión anterior) y sin `delete-account`, `create-checkout-session` ni `stripe-webhook`.

La base se configuró a mano en el SQL Editor (no hay historial de la CLI). El diagnóstico del 1-dic-2026 ([`supabase/diagnostico_remoto.sql`](../supabase/diagnostico_remoto.sql), solo lectura) mostró:
- Datos completos: 177 indicadores, 874 opciones, 7866 resúmenes, 2 encuestas, 13 usuarios (2 admin).
- Migraciones `100`, `200`, `300`, `400` y `500` aplicadas a mano; faltan `150`, `600` y `700`.
- 33 políticas RLS y el trigger `on_auth_user_created` creados a mano, fuera del repo. La migración `700` los quita y deja los permisos como en el repo.

**Importante:** en la CLI actual `db push`, `migration list` y `migration repair` apuntan a la base *local* si no se pasa `--remote`.

```powershell
npx supabase login
npx supabase link --project-ref qapbuyxcscminorcqlyw
# 100 y 300 ya están aplicadas y no se pueden reejecutar (crean políticas/trigger): se marcan como aplicadas.
npx supabase migration repair --remote --status applied 20261120000100 20261120000300
npx supabase migration list --remote
npx supabase db push --remote --include-all --dry-run   # debe listar 150, 200, 400, 500, 600 y 700
npx supabase db push --remote --include-all
```

`200`, `400` y `500` son reejecutables (`ON CONFLICT`), así que se vuelven a aplicar y actualizan títulos y etiquetas. Al terminar, vuelve a correr el diagnóstico: `políticas RLS` solo debe listar nombres `nico_*` y `jcv_*`, y `triggers en auth.users` debe mostrar `on_auth_user_created_profile, on_auth_user_email_confirmed`.

**Alternativa sin terminal (como se configuró originalmente):** en *SQL Editor* pega y ejecuta, en este orden y una por una, `20261120000150_...`, `20261201000600_...` y `20261201000700_...`. Las tres son reejecutables. Si después se quiere usar la CLI, primero hay que marcar todas como aplicadas con `migration repair --remote --status applied <versiones>`.

### 2.1 Autenticación (Dashboard → Authentication)
- **Sign In / Providers → Email:** activar *Confirm email*.
- **Policies / Password:** mínimo **8** caracteres, requisito *letters and digits* (igual que `supabase/config.toml`).
- **URL Configuration → Site URL:** `https://jaliscocomovamos.org` (o la página que quieran mostrar después de confirmar).
- **Emails:** el remitente gratuito de Supabase envía muy pocos correos por hora. Para la demo con JCV conviene configurar SMTP propio (*Authentication → Emails → SMTP Settings*), por ejemplo con Resend o Brevo.

### 2.2 Secretos y funciones

Despliega **después** del `db push`: la nueva `/ask` necesita la tabla `assistant_logs` con sus permisos.

```powershell
npx supabase secrets list                                  # GEMINI_API_KEY ya debería estar
npx supabase secrets set STRIPE_SECRET_KEY=sk_test_<...>
npx supabase functions deploy ask
npx supabase functions deploy delete-account
npx supabase functions deploy create-checkout-session --no-verify-jwt
npx supabase functions deploy stripe-webhook --no-verify-jwt
```

Las funciones solo necesitan `npx supabase login` (no la contraseña de la base). Sin Docker agrega `--use-api`; sin `link` agrega `--remote=qapbuyxcscminorcqlyw`. Los secretos también se pueden cargar en *Dashboard → Edge Functions → Secrets*. `ask` y `delete-account` son de un solo archivo y se pueden pegar en el editor del Dashboard (con *Verify JWT* encendido); `create-checkout-session` y `stripe-webhook` importan `_shared/payments.ts`, así que conviene la CLI.

`SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` ya existen en las funciones; no hay que cargarlas.

### 2.3 Crear la primera cuenta administradora
1. Registra la cuenta en la app y confirma el correo.
2. En **SQL Editor**:
   ```sql
   update public.profiles set role = 'admin' where email = 'correo-del-admin@ejemplo.org';
   ```
   El rol solo puede cambiarse desde aquí; la app no puede asignarse roles.

---

## 3. Stripe en modo prueba

1. En el Dashboard de Stripe activa el interruptor **Test mode**.
2. **Developers → API keys:** copia la *Secret key* (`sk_test_...`) y cárgala con `supabase secrets set` (paso 2.2).
3. **Developers → Webhooks → Add endpoint:**
   - URL: `https://<REF_DEL_PROYECTO>.supabase.co/functions/v1/stripe-webhook`
   - Eventos: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`.
4. Copia el *Signing secret* (`whsec_...`):
   ```powershell
   npx supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_<...>
   ```
5. Prueba en la app: **Menú ☰ → Donativos**, monto, confirmación con huella o PIN, y tarjeta `4242 4242 4242 4242` con cualquier fecha futura y CVC. Al volver a la app, el historial debe cambiar de *Pendiente* a *Confirmado*.

> Para cobrar dinero real, JCV tendría que activar su propia cuenta de Stripe (datos fiscales y bancarios), cambiar a llaves `sk_live_`, crear el webhook en modo live y compilar con `EXPO_PUBLIC_STRIPE_MODE=live`.

---

## 4. APK con EAS

```powershell
npx eas-cli@latest login
npx eas-cli@latest init                       # vincula el proyecto con la cuenta de Expo
npx eas-cli@latest env:set --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value https://<REF>.supabase.co --visibility plaintext
npx eas-cli@latest env:set --environment preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon key> --visibility plaintext
npx eas-cli@latest build --platform android --profile preview
```

Al terminar, EAS entrega un enlace para descargar el `.apk` e instalarlo en Android. Para Play Store se usa el perfil `production` (genera `.aab`).

---

## 5. Lista de verificación antes de enviar el APK a JCV

**Sin cuenta (invitado)**
- [ ] Inicio muestra indicadores destacados; Explorar busca y filtra por dimensión.
- [ ] El detalle de un indicador cambia con los filtros de género, edad y estrato. Sin internet se ve el respaldo offline.
- [ ] Comparar muestra AMG 2026 y la encuesta Tec (o "Aún no hay respuestas" si hay menos de 5).
- [ ] El Asistente pide iniciar sesión.

**Cuenta normal**
- [ ] El registro pide confirmar el correo. Después, el login entra directo y la sesión se restaura al reabrir la app.
- [ ] "¿Olvidaste tu contraseña?" envía el correo.
- [ ] Favoritos se guardan y siguen ahí al reabrir la app.
- [ ] Foro: crear tema y responder.
- [ ] Asistente responde citando fuentes; una pregunta fuera de tema se declina.
- [ ] Donativo de prueba pasa a *Confirmado*.
- [ ] La encuesta Tec indica que se requiere cuenta Tec.
- [ ] Después de 5 minutos inactivo pide huella o PIN.
- [ ] Eliminar cuenta borra la cuenta y regresa a Bienvenida.

**Cuenta `@tec.mx` confirmada**
- [ ] Perfil muestra "Comunidad Tec verificada".
- [ ] Puede responder la encuesta (con aviso de privacidad); queda como *Completada* aun después de reabrir la app.

**Admin**
- [ ] Ve "Administración" en el menú y puede ocultar o publicar indicadores, encuestas, noticias y temas (pide huella o PIN).

**Calidad**
- [ ] `npx tsc --noEmit`, `npx expo lint`, `npm test`, `node --test tests/full-migrations.test.mjs` y `npx expo-doctor` en verde.
