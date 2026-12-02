# Jalisco Cómo Vamos · App móvil

App para explorar, comparar y participar en la **Encuesta Bienestar de Jóvenes AMG 2026** de Jalisco Cómo Vamos (JCV).

Hecha con **Expo SDK 58**, **React Native 0.88**, **React Navigation 7**, **Supabase** (PostgreSQL con RLS, Auth y Edge Functions), **Stripe Checkout** y **Gemini**.

## Funcionalidades

| Módulo | Qué hace |
| :-- | :-- |
| Inicio · Explorar | 177 indicadores reales de la encuesta AMG 2026. Búsqueda y filtros por dimensión, género, edad y estrato. Funciona sin internet gracias al respaldo local. |
| Indicador · Comparar | Gráficas por opción de respuesta y comparativa **AMG 2026 vs. Encuesta Tec** en vivo. Resultados Tec solo agregados y con al menos 5 respuestas por grupo. |
| Asistente IA | Preguntas en lenguaje natural respondidas solo con datos de la encuesta, citando fuentes (`/ask` con Gemini y defensas contra inyección y alucinación). |
| Participar | Encuesta para la comunidad Tec (correo `@tec.mx` confirmado), con aviso de privacidad, borrador cifrado y validación en servidor. Todos pueden ver los resultados. |
| Comunidad | Noticias y foro (temas y respuestas). |
| Perfil | Favoritos sincronizados, verificación Tec, cierre de sesión y eliminación de cuenta. |
| Donativos | Stripe Checkout con confirmación biométrica y estado actualizado por webhook firmado. |
| Administración | Publicar u ocultar contenido, solo con rol `admin` y confirmación biométrica. |

## Cómo correrla

```powershell
npm install
copy .env.example .env.local   # llena la URL y anon key de Supabase
npx expo start
```

Sin `.env.local` la app funciona en **modo demostración**: datos offline, sesión simulada y sin pagos.

**Despliegue completo** (Supabase, Stripe, Gemini y APK): [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).

## Pruebas y calidad

```powershell
npx tsc --noEmit
npx expo lint
npm test                                   # Jest: pantallas, estado, clientes y datos
node --test tests/full-migrations.test.mjs # todas las migraciones + RLS + RPCs en PostgreSQL (PGlite)
node --test tests/nico-database.test.mjs   # reglas de encuesta, foro y administración
node evals/ask-edge.test.js                # contrato y defensas de /ask
npx expo-doctor
```

El workflow `.github/workflows/security-checks.yml` corre todo lo anterior, genera el **SBOM** (CycloneDX) y ejecuta `npm audit` como evidencia de MASVS.

## Estructura

```
App.tsx                    Proveedores globales + bloqueo por inactividad
src/
├── navigation/            Stack raíz → Drawer → Tabs → Stack por pestaña
├── screens/               Pantallas
├── components/            Piezas reutilizables (tarjetas, gráficas, filtros, avisos)
├── context/               Estado global: sesión, favoritos, encuestas
├── lib/ · services/       Cliente Supabase (SecureStore), RPC, /ask, borradores cifrados
├── data/                  Catálogo offline AMG 2026 y lista blanca de filtros
└── theme/                 Paleta de marca JCV
supabase/
├── migrations/            Esquema, RLS, RPCs y datos AMG 2026
└── functions/             ask · create-checkout-session · stripe-webhook · delete-account
evals/                     Evaluación del asistente (casos, oráculos, promptfoo)
tests/                     Pruebas de base de datos en PostgreSQL real (PGlite)
docs/                      Planeación, contrato de datos y guía de despliegue
```

## Seguridad (resumen MASVS)

- **STORAGE:** la sesión se guarda en Keychain/Keystore (`expo-secure-store`) y las cachés con AES-GCM.
- **AUTH:**
  - Supabase Auth con correo confirmado y contraseñas de 8+ caracteres con letras y números.
  - Roles asignados solo por la base de datos; RLS en todas las tablas.
  - Biometría para pagos, administración y desbloqueo por inactividad.
- **NETWORK:** HTTPS obligatorio fuera de desarrollo y tráfico sin cifrar bloqueado en Android.
- **CODE:**
  - Solo RPCs de lista blanca con parámetros nombrados.
  - Validación en cliente y servidor.
  - Dependencias auditadas y SBOM.
- **PRIVACY:**
  - El asistente no guarda el texto de las preguntas.
  - Resultados Tec solo agregados (n ≥ 5).
  - Consentimiento antes de la encuesta y eliminación de cuenta.

## Equipo

Aaron, Carlos, Genaro y Nico. Planeación en [docs/planning](docs/planning/PLAN.md).
