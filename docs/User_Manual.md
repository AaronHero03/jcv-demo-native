# Jalisco Cómo Vamos — Brief User Manual

**Version:** 1.0.0  
**Platforms:** iOS, Android, and Web (Expo / React Native)  
**Dataset:** Encuesta Bienestar de Jóvenes AMG 2026 (177 Indicators · 1,207 Respondents) & Live Tec 2026 Survey

---

## 1. Introduction

The **Jalisco Cómo Vamos (JCV)** mobile application helps citizens and students explore youth well-being data in the Guadalajara Metropolitan Area (AMG). With this app, you can:

- Browse **177 local well-being indicators** online or offline.
- Compare results across demographic groups (gender, age, stratum) and against live **Tec 2026** survey responses.
- Answer active civic surveys with encrypted local draft saving.
- Ask questions in plain language using the **AI Data Assistant**.
- Read curated civic news, participate in community discussions, and support the observatory via donations.

---

## 2. Getting Started

When you open the app, you will see the **Welcome Screen**:

![Welcome Screen](presentation/screenshots/01-welcome.png)

You have three ways to enter:

1. **Explore without an account (Guest Mode):** Tap **"Explorar sin cuenta"** to browse all 177 indicators, compare datasets, and read news immediately.
2. **Sign In:** Tap **"Iniciar sesión"** and enter your registered email and password.
3. **Create an Account:** Register with your email, password, first name, last name, and phone number.
   - **Students (`@tec.mx`):** Confirm your institutional email to automatically receive the **Tec Verified** badge and unlock live Tec surveys.
   - **Forgot Password:** Use the 6-digit recovery code flow on the login screen to reset your password safely.

---

## 3. App Navigation

The application is organized into **5 color-coded bottom tabs** so you always know which section you are in:

| Tab | Color | Main Features |
| :--- | :--- | :--- |
| **Inicio** (Home) | Navy (`#003E79`) | Featured indicators, quick AI prompts, and recent highlights. |
| **Explorar** (Explore) | Orange (`#F8981D`) | Search all 177 indicators by topic, source, and demographic group. |
| **Participar** (Participate) | Dark Pink (`#C60C46`) | Answer the 5-question quick evaluation or 29-question survey. |
| **Comunidad** (Community) | Green (`#D5E04D`) | Read local civic news and join citizen forum discussions. |
| **Perfil** (Profile) | Yellow (`#FFC425`) | Manage your account, saved favorites, and `@tec.mx` verification. |

### Side Menu (Drawer)
Tap the **menu icon (`☰`)** in the top-left corner of any main tab to access secondary pages: **Donations (Stripe)**, **About JCV**, **Methodology**, **Privacy Notice**, **Help / FAQ**, and **Administration** (visible only to authorized admin accounts).

---

## 4. Exploring & Comparing Data

### Home Dashboard (`Inicio`)
The Home screen gives you a quick overview of the AMG 2026 Youth Well-being Survey, suggested questions for the AI Assistant, and featured indicators.

![Home Screen](presentation/screenshots/02-home.png)

### Filtering & Comparing (`Explorar` & `Comparar A/B`)
1. Open **Explorar** to search indicators by keyword or filter by **Source** (`AMG 2026` or `Encuesta Tec`), **Dimension** (Well-being, Education, etc.), and **Group** (`Todos`, `Género`, `Edad`, `Estrato`).
2. Tap any indicator card to view full details, response charts, and bookmark it as a favorite.
3. Open **Comparar A/B** to contrast two groups side by side (for example, *Men vs. Women* or *AMG 2026 vs. Live Tec 2026*):

![Compare A/B Screen](presentation/screenshots/03-compare.png)

---

## 5. Participating in Surveys (`Participar`)

To contribute to live civic data:

1. Go to the **Participar** tab to view available surveys, including the **5-Question Quick Evaluation (~2 min)** and the **29-Question Youth Well-being Survey (~9 min)**.
2. Tap **"Responder encuesta"** (requires a verified `@tec.mx` account for the Tec survey).
3. Your progress is automatically saved on your device as an **AES-GCM encrypted draft**, so you can close the app and continue later without losing your answers.
4. Tap **Submit** on the final question. Each user can submit once per survey.

![Participate Screen](presentation/screenshots/04-survey.png)

---

## 6. Using the AI Data Assistant (`IA`)

Tap the **IA** button in the top-right header (or **"Escribir mi pregunta"** on the Home screen) to open the **JCV Data Assistant**:

![AI Assistant Screen](presentation/screenshots/05-assistant.png)

- **Sign-in required:** You must be signed in to send questions.
- Ask questions in natural language (e.g., *"How satisfied are young people with their lives?"* or *"Compare happiness between men and women"*).
- The assistant responds using verified AMG 2026 survey numbers and cites its data sources. Your prompt text is never stored in server logs.

---

## 7. Community, Profile & Donations

### Community (`Comunidad`)
- **News:** Read editorial summaries of local media reports and bookmark articles.
- **Forum:** Signed-in users can create new discussion topics and reply to existing threads.

### Profile (`Perfil`)
Open the **Perfil** tab to view your favorites count, completed surveys, **Mis favoritos**, and **Verificación Tec** status. Signed-in users can also log out or permanently delete their account (which removes personal data and anonymizes past forum posts).

![Profile Screen](presentation/screenshots/06-profile.png)

### Donations (`Donativos`)
Open the side menu (`☰`) and tap **Donativos** to support the Jalisco Cómo Vamos civic observatory through **Stripe Checkout** (test mode) or view SPEI donation details.

---

## 8. Security & Privacy Features

- **Encrypted Session Storage:** Authentication tokens are stored in iOS Keychain / Android Keystore (`expo-secure-store`).
- **Automatic Inactivity Lock:** After **5 minutes** of inactivity (or returning from the background), the app locks automatically and requires **Face ID, Fingerprint, or device PIN** to unlock.
- **HTTPS-Only Communication:** All remote traffic is encrypted over HTTPS; cleartext HTTP traffic is blocked in production builds.
- **Offline Access:** All 177 AMG 2026 indicators remain readable without an internet connection.

---

## 9. Quick Troubleshooting

| Issue | Solution |
| :--- | :--- |
| Cannot open a survey or AI Assistant | Make sure you are signed in (and verify your `@tec.mx` email for Tec surveys). |
| App asks for Face ID / PIN | The 5-minute inactivity lock was triggered. Authenticate with your device or tap **Log Out**. |
| "Sin respuestas aún" on Encuesta Tec | Live Tec 2026 breakdowns appear once the minimum privacy response threshold is reached. |
| Offline mode | You can still browse all 177 AMG 2026 indicators; live surveys and AI require internet access. |
