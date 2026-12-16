<p align="center">
  <img src="assets/readme/gojo.jpg" alt="Ilustración de portada de ZenBot" width="100%">
</p>

<h1 align="center">ZenBot</h1>

<p align="center">
  Un bot de WhatsApp multidispositivo para comunidades, juegos, multimedia y gestión de grupos.
  <br>
  Cada instalación conserva su propia configuración, sus datos y sus sesiones.
</p>

<p align="center">
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-22.5%2B-7B61FF?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js 22.5 o superior"></a>
  <a href="https://github.com/Axelix09/ZenBot/blob/main/LICENSE"><img src="https://img.shields.io/badge/licencia-GPL--3.0--only-5D4BDB?style=for-the-badge" alt="Licencia GPL-3.0-only"></a>
  <a href="https://github.com/Axelix09/zyrix"><img src="https://img.shields.io/badge/conexión-Zyrix-30265E?style=for-the-badge" alt="Biblioteca Zyrix"></a>
  <img src="https://img.shields.io/badge/datos-SQLite%20%7C%20MongoDB-30265E?style=for-the-badge" alt="SQLite o MongoDB">
</p>

<p align="center">
  <a href="#funciones">Funciones</a> ·
  <a href="#instalación">Instalación</a> ·
  <a href="#configuración">Configuración</a> ·
  <a href="#termux-en-android">Termux</a> ·
  <a href="#seguridad">Seguridad</a>
</p>

ZenBot reúne herramientas para grupos, juegos, economía, búsquedas y contenido multimedia. En WhatsApp, escribí **`.menu`** para consultar los comandos disponibles en esa instalación.

## Funciones

| Área | Qué incluye |
| --- | --- |
| **Grupos** | Moderación, anti-enlaces, bienvenidas y herramientas para administradores. |
| **Juegos y economía** | Juegos, niveles, monedas, banco, tienda, trabajos y rachas. |
| **Multimedia** | Búsquedas y descargas de varias plataformas, stickers y conversión de archivos. |
| **Comunidad** | Registro, perfiles, mascotas, parejas y rankings. |
| **Anime y utilidades** | Búsquedas, imágenes, convertidores y herramientas cotidianas. |
| **Sub-bots** | Sesiones independientes que pueden funcionar junto al bot principal. |

El catálogo cambia según la configuración y el contexto del chat. El menú de la propia instancia es la referencia para los comandos habilitados.

## Instalación

### Requisitos

- **Node.js 22.5 o posterior** y npm.
- **FFmpeg** disponible en `PATH` para conversiones, audio y stickers animados.
- Una cuenta de WhatsApp para vincular el bot.
- Chromium es opcional. Solo se usa para algunas tarjetas con renderizado HTML.

Como referencia, reservá **512 MB de RAM libre y 1 GB de espacio** como mínimo. Las conversiones y descargas grandes pueden necesitar más recursos. Cada sub-bot también consume memoria.

### Descarga y dependencias

```bash
git clone https://github.com/Axelix09/ZenBot.git
cd ZenBot
npm ci
```

`npm ci` instala las versiones fijadas en `package-lock.json`. En una instalación nueva, no reemplaces este paso por una actualización manual de dependencias.

Para iniciar ZenBot:

```bash
npm start
```

Durante el primer inicio, seguí las instrucciones de la terminal para indicar el número y vincular la cuenta. Para desarrollo, podés usar `npm run dev`, que reinicia el proceso cuando detecta cambios.

## Vinculación con WhatsApp

1. Iniciá ZenBot con `npm start`.
2. Si la terminal solicita el número, ingresalo con el código de país.
3. En WhatsApp, abrí **Dispositivos vinculados** y elegí la opción para vincular con número de teléfono.
4. Escribí en el teléfono el código temporal que muestra la terminal.

La sesión se guarda en `ZenSessions/`. Cada sub-bot tiene su propia sesión. No compartas esa carpeta ni copies sus credenciales a otro repositorio.

## Configuración

### Ajustes de la instancia

Los valores base están en `zen.config.js`. Para tus ajustes personales, creá `zen.config.local.js` y exportá solo los valores que quieras cambiar:

```js
export const ZenConfig = {
  ownerNumbers: ['549XXXXXXXXXX'],
  nsfwEnabled: false
};
```

Reemplazá el número de ejemplo por el tuyo, con código de país y solo dígitos. `botPhoneNumber` es opcional; si lo dejás vacío, ZenBot solicita el número al iniciar cuando lo necesita.

`zen.config.local.js` está excluido de Git y sus valores pisan los del archivo base. Así podés actualizar el proyecto sin perder tus ajustes.

> **Contenido para adultos:** `nsfwEnabled` está activado por defecto. Desactivalo en tu configuración si no querés habilitar esos comandos. La edad de registro es declarada por cada usuario y no se verifica de forma independiente.

### Variables de entorno

Copiá `.env-example` a `.env` y completá únicamente las opciones que vayas a usar. El archivo `.env` está excluido de Git.

| Variable | Uso |
| --- | --- |
| `MONGODB_URI` | Opcional. Usa MongoDB en lugar de la base SQLite local. |
| `LUX_API_URL` | Opcional. Cambia la URL base de la API de búsquedas y descargas. |
| `ZENBOT_SERVICE_TOKEN` | Habilita la autenticación del servicio interno y su integración con el portal. |
| `ZENBOT_ADMIN_PASSWORD` | Protege el panel privado `/admin`. |
| `ZENBOT_ADMIN_SECRET` | Opcional. Define una clave independiente para firmar sesiones del panel. |
| `AKIRAX_PANEL_URL`, `AKIRAX_API_KEY`, `AKIRAX_SERVER_ID` | Datos para la integración del servidor con Akirax. Mantenelos solo en el servidor. |

El servicio interno también puede configurarse con puerto, orígenes CORS permitidos y límites de sub-bots. Encontrás todas las opciones y sus comentarios en `.env-example`.

## Datos y almacenamiento

SQLite es el motor predeterminado. La base se crea en `lib/database/sqlite/zenbot.sqlite`. Si configurás `MONGODB_URI`, ZenBot intenta usar MongoDB y puede continuar con SQLite local si MongoDB no está disponible.

En Node.js 22.5 o posterior, el proyecto puede usar `node:sqlite`; `better-sqlite3` queda como alternativa. Hacé una copia de seguridad de la base antes de cambiar de instalación o borrar archivos.

## Portal y sub-bots

El servicio de ZenBot ofrece el portal de sub-bots y un panel privado en `/admin`. Se inicia junto al bot cuando está configurado `ZENBOT_SERVICE_TOKEN` o `ZENBOT_ADMIN_PASSWORD`. También podés ejecutarlo por separado:

```bash
npm run service
```

En una instalación independiente, `.code` genera el flujo local de vinculación. Si el socket funciona como sub-bot administrado, `.code` dirige al portal oficial de ZenBot. Los límites y sesiones se administran por instalación.

## Termux en Android

Instalá Termux desde F-Droid o desde sus versiones oficiales de GitHub. La edición antigua de Play Store puede no ser compatible.

```bash
pkg update && pkg upgrade
pkg install git nodejs ffmpeg
git clone https://github.com/Axelix09/ZenBot.git
cd ZenBot
npm ci
npm start
```

Mantené el proyecto dentro del directorio privado de Termux, no en `/sdcard`. Android puede cerrar Termux cuando queda en segundo plano; desactivá la optimización de batería y usá `termux-wake-lock` si necesitás mantener la conexión.

ZenBot no descarga Chromium. Sin Chromium, las tarjetas que dependen del renderizado HTML envían su alternativa de texto. Para stickers animados y conversiones necesitás FFmpeg. La disponibilidad de módulos nativos de imagen puede variar según el dispositivo.

## Estructura del proyecto

```text
zen.js              inicio del bot
soul.js             carga y despacho de comandos
zen.config.js       configuración base
comandos/           comandos organizados por categoría
lib/core/           contexto, permisos y resolución de objetivos
lib/database/       adaptadores de SQLite y MongoDB
lib/game/           lógica de juegos y economía
lib/media/          stickers, archivos y tarjetas
lib/messaging/      mensajes, interacciones y estilos
lib/runtime/        conexiones, sockets y tareas de fondo
lib/scraping/       scrapers y alternativas locales
lib/services/       servicios externos y sub-bots
assets/             imágenes y recursos visuales
```

## Seguridad

- **No publiques `ZenSessions/`.** Guarda las credenciales de WhatsApp.
- **No subas `.env` ni `zen.config.local.js`.** Pueden contener tokens, contraseñas o datos personales.
- **Protegé el panel `/admin`.** Elegí una contraseña larga y compartila solo con administradores de confianza.
- **Mantené las claves de Akirax en el servidor.** Nunca las incluyas en el frontend ni en capturas públicas.
- **Revisá `nsfwEnabled`.** El valor inicial activa los comandos para adultos.
- **Ejecutá una sola instancia por sesión.** No compartas la misma carpeta `ZenSessions/` entre procesos simultáneos.

El `.gitignore` excluye sesiones, archivos `.env`, temporales y bases de datos locales. Esa protección no reemplaza la revisión de lo que subís.

## Ayuda y comunidad

- **Novedades:** [canal oficial de WhatsApp](https://whatsapp.com/channel/0029Vb6OR9O2v1IvoXO5oT2c)
- **Consultas y comunidad:** [grupo oficial de WhatsApp](https://chat.whatsapp.com/EvpkXAuDcCvJuU8HJT1n6V)
- **API de búsquedas y descargas:** [LuxInfinity](https://luxinfinity.vercel.app/)
- **Biblioteca de conexión:** [Zyrix](https://github.com/Axelix09/zyrix)

## Licencia

ZenBot se distribuye bajo la licencia [GPL-3.0-only](LICENSE). Revisá el archivo `LICENSE` antes de redistribuir o modificar el proyecto.

<p align="center">
  <a href="https://github.com/Axelix09/ZenBot">Ver ZenBot en GitHub</a>
  <br>
  <sub>Desarrollado por Axelix09.</sub>
</p>
