# Integración LuxInfinity · ZenBot · Akirax Host

Portal oficial: `https://luxinfinity.vercel.app/zenbot`
Ejecución: ZenBot en Akirax Host (Pterodactyl)
Administración: panel privado servido por ZenBot + comandos de WhatsApp

---

## 1. Auditoría de lo existente (reutilizado, no duplicado)

ZenBot ya tenía la base completa de sub-bots; la integración se apoya en ella en lugar de reimplementarla.

| Pieza existente | Uso en la integración |
| --- | --- |
| `lib/baileys.js` (`Launcher`, `createLauncher`, `requestPairingCode`) | Generación **real** del código de vinculación y reconexión |
| `lib/services/subbots.js` | Ciclo de vida de instancias, carpetas de sesión, límite de memoria |
| `lib/runtime/subbot-registry.js` | Registro de instancias activas para la política de grupos |
| `lib/runtime/subbot-settings.js` | Ajustes por sub-bot (anticall) |
| `comandos/JADIBOT/*` | Administración por WhatsApp existente |
| `comandos/PRINCIPAL/Code.js` (nuevo) | `.code` responde con el enlace al portal |

Lo agregado:

| Archivo | Responsabilidad |
| --- | --- |
| `lib/services/admin-store.js` | Ajustes, límites, fichas de bots y auditoría en `ZenSessions/admin/state.json` |
| `lib/services/subbot-manager.js` | Administrador central: solicitar código, pausar, reanudar, reiniciar, eliminar, estado del sistema |
| `lib/services/akirax.js` | Cliente de la API Client de Pterodactyl (solo backend) |
| `lib/server/admin-auth.js` | Sesiones administrativas firmadas (HMAC) |
| `lib/server/internal-api.js` | Servicio HTTP interno con dos autenticaciones separadas |
| `public/admin/*` | Panel administrativo privado |
| `routes/zenbot.js` + `public/zenbot.html` (repo **LuxInfinity**) | Portal `/zenbot` y puente autenticado hacia ZenBot |

No se creó ningún sistema paralelo de sub-bots ni se reemplazaron funciones existentes.

---

## 2. Arquitectura

```
Navegador
   │  HTTPS
   ▼
LuxInfinity (Vercel)  ── token de servicio ──►  ZenBot (Akirax)  ── API Client ──►  Panel Pterodactyl
 portal /zenbot                                  servicio interno                     recursos del servidor
                                                  │
                                                  └── Baileys ──► WhatsApp (sesión por sub-bot)
```

Tres capas con responsabilidades separadas:

1. **Akirax / Pterodactyl (API Client)**: servidor y sus recursos.
2. **Servicio interno de ZenBot**: instancias, sesiones, límites, configuración, procesos.
3. **Panel administrativo**: interfaz privada que reúne ambas capas.

Reglas respetadas:

- Ninguna conexión persistente de WhatsApp corre en Vercel.
- El navegador nunca recibe credenciales de WhatsApp ni la API Key de Akirax.
- La API Client no se usa para crear sub-bots: cada sub-bot es una instancia del mismo código, con su carpeta de sesión.

### Instancias

- Todas usan la instalación central de ZenBot (no hay copias del proyecto).
- Cada número tiene su directorio `ZenSessions/subbots/<número>` con `creds.json` propio.
- Un número = una instancia (estructura del servicio, no un valor editable).
- Duplicados y carreras: `subbot-manager.js` mantiene un `Map` de solicitudes en curso por número y `subbots.js` rechaza iniciar una instancia ya existente.

---

## 3. API de Akirax: lo verificado

Rutas de la **API Client** de Pterodactyl utilizadas (documentación oficial del panel):

| Operación | Ruta |
| --- | --- |
| Listar servidores de la cuenta | `GET /api/client` |
| Permisos del usuario | `GET /api/client/permissions` |
| Detalle del servidor | `GET /api/client/servers/{server}` |
| Recursos y consumo | `GET /api/client/servers/{server}/resources` |
| Encender / apagar / reiniciar / forzar | `POST /api/client/servers/{server}/power` con `{ "signal": "start" \| "stop" \| "restart" \| "kill" }` |
| Actividad | `GET /api/client/servers/{server}/activity` |
| Credenciales de consola | `GET /api/client/servers/{server}/websocket` |

Cabeceras usadas:

```
Authorization: Bearer ${AKIRAX_API_KEY}
Accept: Application/vnd.pterodactyl.v1+json
Content-Type: application/json
```

### Lo que esta API NO permite (y por eso no se intenta)

- **Crear servidores**: es exclusivo de la API Application (`POST /api/application/servers`). No se usa.
- **Administrar allocations, nodos o usuarios**: API Application / Admin.
- **Leer logs por REST**: Pterodactyl no expone logs por HTTP. Se obtiene el token por `GET .../websocket` y las líneas llegan por WebSocket (`send logs` / `console output`). El panel lee un bloque acotado de líneas y requiere Node 22+ (WebSocket nativo).

### Configuración necesaria en el panel

1. Cuenta → **API Credentials** → crear una **Client API Key**.
2. La key hereda los permisos del usuario; para el panel alcanza con acceso al servidor y permisos de `control.start`, `control.stop`, `control.restart`, `websocket.connect` y lectura de actividad.
3. No hace falta habilitar nada de Application API.
4. Copiar la key en la variable `AKIRAX_API_KEY` del entorno de ZenBot (nunca en el repositorio).

---

## 4. Flujo de vinculación

1. El usuario entra a `/zenbot` e ingresa su número.
2. LuxInfinity valida y llama a `POST /api/zenbot/link/request` del servicio interno con el token de servicio.
3. ZenBot comprueba si el número ya tiene sesión:
   - con sesión activa → estado `connected`/`starting`;
   - con sesión pausada → reanuda la instancia guardada;
   - sin sesión → crea la instancia y pide el código con Baileys.
4. El código vuelve al portal (nunca se registra en logs ni se persiste).
5. El usuario vincula el dispositivo en WhatsApp.
6. `Launcher` detecta `open`; el estado pasa a `connected` y la ficha del bot guarda `lastConnectionAt`.
7. El portal hace polling con un token firmado (sin estado) y muestra el resultado.

El portal no inventa códigos: si el servicio no puede generar uno, muestra el error real.

---

## 5. Variables de entorno

### En Akirax Host (ZenBot)

| Variable | Obligatoria | Uso |
| --- | --- | --- |
| `AKIRAX_PANEL_URL` | Sí (Akirax) | `https://console.akirax.net` |
| `AKIRAX_API_KEY` | Sí (Akirax) | Client API Key del panel |
| `AKIRAX_SERVER_ID` | Recomendada | Identificador corto o UUID del servidor; si falta se usa el primero visible |
| `ZENBOT_SERVICE_TOKEN` | Sí | Secreto compartido con LuxInfinity (Bearer) |
| `ZENBOT_ADMIN_PASSWORD` | Sí (panel) | Contraseña para entrar al panel |
| `ZENBOT_ADMIN_SECRET` | Opcional | Clave de firma de sesiones; por defecto usa la contraseña |
| `ZENBOT_SERVICE_PORT` | Opcional | Puerto del servicio interno (por defecto `8787`) |
| `ZENBOT_ALLOWED_ORIGINS` | Opcional | Orígenes extra permitidos por CORS (separados por coma) |
| `ZENBOT_TRUST_PROXY` | Opcional | `1` si hay proxy delante (usa `X-Forwarded-For` para límites) |
| `ZENBOT_PORTAL_URL` | Opcional | Enlace que muestra `.code` (por defecto el de producción) |
| `ZENBOT_MAX_SUBBOTS`, `ZENBOT_MAX_RUNNING`, `ZENBOT_CODES_PER_HOUR`, `ZENBOT_CODE_COOLDOWN`, `ZENBOT_MAX_RELAUNCHES`, `ZENBOT_MEMORY_ALERT` | Opcional | Valores iniciales de límites; luego se editan desde el panel |

### En Vercel (LuxInfinity)

| Variable | Obligatoria | Uso |
| --- | --- | --- |
| `ZENBOT_SERVICE_URL` | Sí | URL pública/privada del servicio interno de ZenBot (por ejemplo `https://tu-servidor:8787`) |
| `ZENBOT_SERVICE_TOKEN` | Sí | El mismo `ZENBOT_SERVICE_TOKEN` de Akirax |
| `ZENBOT_API_SECRET` | Recomendada | Firma de los tokens de consulta de estado; si falta se usa `ZENBOT_SERVICE_TOKEN` |
| `ZENBOT_API_URL` | Compatibilidad | Alias de `ZENBOT_SERVICE_URL` para proyectos LuxInfinity existentes |

Nunca configures `AKIRAX_API_KEY` en Vercel: el portal no la necesita.

---

## 6. Límites aplicados en el backend

Configurables desde el panel (`/admin` → Límites) y aplicados en:

| Límite | Dónde se aplica |
| --- | --- |
| `maxSubbots` | `getLimit()` en `subbots.js` (registro e inicio) |
| `maxRunning` | `getRunningLimit()` / `requestPairing()` |
| `codesPerHour` y `codeCooldownSeconds` | `requestPairing()` antes de crear la instancia |
| `maxRelaunchesPerWindow` | `Launcher` (`maxRelaunches`) |
| `memoryAlertPercent` | Alerta en el resumen del panel |
| Inicio automático y reconexión | `autoStartSubBots()` y ajustes del panel |

Cambiar un límite global no modifica las preferencias individuales de cada sub-bot (prefijo, comandos, etc.).

---

## 7. API interna (referencia)

Portal (requiere `Authorization: Bearer <ZENBOT_SERVICE_TOKEN>`):

- `POST /api/zenbot/link/request` → `{ number }`
- `GET /api/zenbot/link/status?number=...`

Panel (requiere sesión administrativa):

- `POST /api/admin/login` → `{ password }`
- `GET /api/admin/overview`
- `GET /api/admin/subbots?q=&status=`
- `POST /api/admin/subbots/{number}/pause|resume|restart`
- `DELETE /api/admin/subbots/{number}`
- `GET /api/admin/sessions`
- `POST /api/admin/sessions/{number}/reset`
- `GET|PUT /api/admin/limits`
- `GET|PUT /api/admin/settings`
- `GET /api/admin/audit?limit=`
- `GET /api/admin/errors?limit=`
- `GET /api/admin/akirax/servers|server|permissions|activity|logs`
- `POST /api/admin/akirax/power` → `{ signal }`

Público: `GET /api/health` (sin datos sensibles).

---

## 8. Despliegue

### ZenBot en Akirax

1. Subir el proyecto al servidor y `npm install`.
2. Configurar las variables de la sección 5 en el panel de Akirax.
3. Abrir el puerto del servicio (`ZENBOT_SERVICE_PORT`) en la allocation del servidor y exponerlo con el proxy/SSL que uses; LuxInfinity debe poder alcanzarlo por HTTPS.
4. `npm start` arranca el bot y, si hay credenciales, también el servicio interno (`http://0.0.0.0:8787`).
   Para levantar solo el panel: `npm run service`.
5. Entrar a `https://<host>:<puerto>/admin` con `ZENBOT_ADMIN_PASSWORD`.

### LuxInfinity en Vercel

El portal ya está integrado en el repositorio `Axelix09/LuxInfinity`:

- `public/zenbot.html` — página pública servida en `/zenbot`.
- `routes/zenbot.js` — router montado en `/api` (sin caché) con `request-code` y `status`.
- `server.js` — ruta de página y montaje del router.
- `ZENBOT.md` — documentación de la integración dentro de ese repo.

Solo falta configurar en Vercel `ZENBOT_SERVICE_URL`, `ZENBOT_SERVICE_TOKEN` y `ZENBOT_API_SECRET`, y redesplegar. No se configura ninguna clave de Akirax en Vercel.

---

## 9. Seguridad

- Token de servicio y contraseña administrativa separados; sin credenciales el servicio no expone rutas.
- Comparación de tokens en tiempo constante y sesiones firmadas con HMAC (8 h).
- Límites de peticiones por IP en el portal y en el servicio; los límites de negocio se aplican en ZenBot.
- El código de vinculación no se registra en logs ni en `state.json`.
- Errores hacia el navegador sin trazas internas.
- Las credenciales de WhatsApp nunca se leen, muestran ni descargan desde el panel.
- CORS cerrado salvo orígenes configurados.
- Cada consulta de estado se firma con el número y su vencimiento: no se puede consultar otro número.

---

## 10. Pruebas

Verificadas en este entorno (sin credenciales reales):

- Arranque del servicio interno y `/api/health`.
- Login administrativo, rechazo de contraseña incorrecta y de token inválido.
- Lectura y escritura de límites y configuración con persistencia en disco.
- `GET /api/admin/subbots`, `/sessions`, `/overview`, `/audit`, `/errors`.
- Respuestas controladas de Akirax sin configurar (`503 akirax_not_configured`).
- Portal `/zenbot` servido por LuxInfinity (Express local y Vercel) con el sobre `{ creator, status, data }`.
- Router `routes/zenbot.js` probado contra el servicio real: número inválido (400), sin configuración (503), token inválido o de otro número (401), token válido sin sesión (200 `none`).
- Validación de número y límite de peticiones del portal.
- Firma y vencimiento de los tokens de estado.

Pendientes de entorno real:

- Vinculación real con WhatsApp (requiere número y sesión).
- Llamadas reales a Akirax (requiere API Key y servidor).
- Lectura de consola por WebSocket (requiere Node 22+ y permisos).
