<p align="center">
  <img src="assets/readme/gojo.jpg" alt="ZenBot" width="100%">
</p>

<h1 align="center">ZenBot</h1>

<p align="center">
  <b>Bot de WhatsApp multi-dispositivo con juegos, economía, descargas y comandos de grupo.</b><br>
  Construido sobre <a href="https://github.com/Axelix09/zyrix">Zyrix</a> · 284 comandos · 19 categorías
</p>

<p align="center">
  <img src="https://readme-typing-svg.demolab.com?font=Baloo+2&weight=600&size=23&duration=2800&pause=1200&color=C77DFF&background=FFFFFF00&center=true&vCenter=true&width=640&height=52&lines=%E0%AD%A8%E0%AD%A7%20juegos%2C%20econom%C3%ADa%20y%20rachas;%E1%9D%B0%20descargas%20de%20todo;%E2%9C%A7%20anime%2C%20b%C3%BAsquedas%20e%20IA;%E2%82%8D%E1%90%A2..%E1%90%A2%E2%82%8E%20subbots%20ilimitados" alt="Qué trae ZenBot">
</p>

<p align="center">
  <a href="https://whatsapp.com/channel/0029Vb6OR9O2v1IvoXO5oT2c"><img src="https://img.shields.io/badge/CANAL-25D366?style=for-the-badge&logo=whatsapp&logoColor=white" alt="Canal de WhatsApp"></a>
  <a href="https://chat.whatsapp.com/EvpkXAuDcCvJuU8HJT1n6V"><img src="https://img.shields.io/badge/COMUNIDAD-128C7E?style=for-the-badge&logo=whatsapp&logoColor=white" alt="Comunidad de WhatsApp"></a>
  <a href="https://luxinfinity.vercel.app/"><img src="https://img.shields.io/badge/API%20LUXINFINITY-8A2BE2?style=for-the-badge&logo=vercel&logoColor=white" alt="API gratuita"></a>
</p>

<p align="center">
  <img alt="Node 22.5 o superior" src="https://img.shields.io/badge/node-%E2%89%A522.5-2b1d4f?style=flat-square">
  <img alt="Zyrix" src="https://img.shields.io/badge/zyrix-github-2b1d4f?style=flat-square">
  <img alt="SQLite y MongoDB" src="https://img.shields.io/badge/datos-sqlite%20%7C%20mongodb-2b1d4f?style=flat-square">
  <img alt="Licencia GPL-3.0-only" src="https://img.shields.io/badge/licencia-GPL--3.0--only-F107A3?style=flat-square">
</p>

<p align="center">
  <a href="#-instalación"><b>Instalación</b></a> ·
  <a href="#-qué-trae"><b>Comandos</b></a> ·
  <a href="#️-configuración"><b>Configuración</b></a> ·
  <a href="#-instalación-en-termux-limitaciones"><b>Termux</b></a> ·
  <a href="#️-antes-de-dejarlo-corriendo"><b>Seguridad</b></a>
</p>

ZenBot junta en un solo bot comandos para grupos, juegos, economía, multimedia y otras utilidades. El menú que aparece en cada chat depende de la configuración de esa instalación: escribí **`.menu`** para verlo.

## ✨ Qué trae

| | | |
|:--|:--|:--|
| 💬 **Grupos**<br>Moderación, anti-link, bienvenidas y avisos | 🎮 **Juegos**<br>Trivia, ttt, ship, acertijos y más | 💰 **Economía**<br>Monedas, banco, tienda, trabajos y rachas |
| 📥 **Descargas**<br>YouTube, TikTok, Instagram, Drive y más | 🌸 **Anime y búsquedas**<br>Waifus, wallpapers, stickers y webs | 🤖 **IA y utilidades**<br>Chatbot, convertidores y herramientas del día a día |
| 👥 **Registro y social**<br>Perfiles, parejas, mascotas y rankings | 🛰️ **Sub-bots**<br>Sockets independientes del bot principal | 🛠️ **Panel de owner**<br>Administración completa desde el chat |

## 🚀 Instalación

```bash
git clone https://github.com/Axelix09/ZenBot.git
cd ZenBot
npm install
npm start
```

Para desarrollo, `npm run dev` reinicia el proceso cuando detecta cambios. Al arrancar por primera vez, seguí el código que muestra la terminal para [vincular WhatsApp](#-vincular-whatsapp).

## 📋 Requisitos

Necesitás una **terminal** (o cualquier entorno que te deje correr comandos) con:

- **Node.js 22.5 o superior** y **npm**. Es obligatorio: desde esa versión viene `node:sqlite` (sin `--experimental-sqlite` desde 22.13) y la base de datos funciona sin compilar nada. Con Node 20 o anterior el bot no arranca, y `file-type` y `better-sqlite3` tampoco aceptan versiones viejas.
- **FFmpeg**: lo usan las conversiones, stickers animados, audios y varias descargas.
- Una cuenta de WhatsApp para vincular el bot.
- Opcional: Chromium, solo para las tarjetas con render HTML (si no está, esos comandos mandan solo el texto).

Sirve cualquier terminal de Linux, macOS, Windows, Termux en Android o la consola de un hosting, siempre que tenga lo de arriba.

| Recurso | Mínimo | Recomendado |
| --- | --- | --- |
| RAM libre | 512 MB | 1 GB o más |
| Almacenamiento libre | 1 GB | 2 GB o más |

- Son valores aproximados: dependen de los comandos que uses. Las conversiones con FFmpeg y las descargas grandes son lo que más memoria y espacio temporal consumen.
- El almacenamiento cubre `node_modules`, la carpeta `tmp/`, la base de datos y la sesión de WhatsApp.
- Cada subbot necesita memoria extra: ZenBot no levanta uno si hay menos de **250 MB de RAM libre**.

## 📱 Instalación en Termux (limitaciones)

<details open>
<summary><b>Pasos, adaptaciones automáticas y límites de Android</b></summary>

Instalá Termux desde **F-Droid** o **GitHub**; la versión de Play Store está desactualizada. Después:

```bash
pkg update && pkg upgrade
pkg install git nodejs ffmpeg
git clone https://github.com/Axelix09/ZenBot.git && cd ZenBot
npm install
npm start
```

No hay nada que descargue Chromium: las tarjetas HTML solo usan un Chromium ya instalado en el sistema y, si no existe, esos comandos responden con su texto.

#### 🔧 Qué se adapta solo

- **Base de datos**: `better-sqlite3` es opcional. Si no compila, ZenBot usa `node:sqlite`, el módulo SQLite que ya trae Node 22.5 o superior, y guarda en el mismo archivo de siempre. Con Node 20 o anterior no hay ninguno de los dos y el bot se detiene al iniciar.
- **Imágenes**: `sharp` también es opcional. Si no hay binario para Android, prueba el build WebAssembly: `npm install @img/sharp-wasm32`. Es más lento, pero genera tarjetas y stickers.
- **Alternativa nativa**: `pkg install libvips` y después `PKG_CONFIG_PATH=$PREFIX/lib/pkgconfig npm install --build-from-source sharp`. Rinde mejor que WebAssembly.
- **Chromium**: no hay ningún paquete que lo descargue. Las tarjetas HTML usan un Chromium ya instalado en el sistema si lo encuentran; en Termux o sin Chromium el comando responde solo con su texto.
- **FFmpeg**: sale de `pkg install ffmpeg` y lo necesitan conversiones, stickers animados y descargas.

#### ⚠️ Limitaciones de Android

- **Segundo plano**: Android puede cerrar Termux para ahorrar batería y el bot se desconecta. Desactivá la optimización de batería para Termux y usá `termux-wake-lock`.
- **Sesión abierta**: si cerrás Termux, el bot se detiene. Podés usar `tmux` para dejarlo corriendo.
- **Recursos limitados**: con poca RAM, las conversiones con FFmpeg pueden ser lentas o fallar, y conviene usar pocos subbots (o ninguno).
- Guardá el proyecto dentro del home de Termux, no en `/sdcard`: el almacenamiento compartido da problemas de permisos con `node_modules`.
- Dependés de la conexión del celular: si cambia de red o se queda sin datos, el bot se cae.

</details>

## ☁️ Hosting 24/7

Si necesitás que el bot quede siempre arriba, un hosting como Akirax Host es mejor opción que Termux:

1. Entrá a [home.akirax.net](https://home.akirax.net) y creá una cuenta con **Create Account**.
2. Creá tu servidor desde el panel y revisá que el plan cubra los requisitos de RAM y almacenamiento de [Requisitos](#-requisitos).
3. Subí o cloná ZenBot siguiendo los pasos de [Instalación](#-instalación) y ejecutá `npm start`.

## ⚙️ Configuración

Los datos de cada instalación se editan en `zen.config.js`:

```js
ownerNumbers: [],
botPhoneNumber: '',
```

Agregá tus números a `ownerNumbers` usando código de país y solo dígitos. `botPhoneNumber` es opcional: si lo dejás vacío, ZenBot te pide el número al iniciar y, una vez vinculado, toma el número real de la sesión conectada (no necesitás escribirlo en la config). Si ya tenés sub-bots vinculados y sin sesión principal, arranca en **modo solo sub-bots** (no levanta socket principal y los sub-bots guardados se inician igual); ahí podés escribir tu número en la consola para tener bot principal de nuevo, o configurar `botPhoneNumber` y reiniciar. No subas tu configuración personal ya completada a un repositorio público.

Si actualizás el bot sobrescribiendo archivos, poné tu configuración personal en `zen.config.local.js` (mismo formato, ignorado por git y no incluido en las actualizaciones): los valores que definas ahí pisan los de `zen.config.js` y el resto queda igual.

Los sub-bots son independientes del bot principal: se inician al arrancar el proceso y, si el principal se cae o no está vinculado, siguen respondiendo en grupos y en privado.

En el mismo archivo podés cambiar el prefijo, el nombre del bot, el límite de subbots y otros ajustes. `nsfwEnabled` controla los comandos para adultos; la edad del registro es declarada por el usuario y no se verifica de forma independiente.

## 🔑 Variables de entorno (`.env`)

Copiá `.env-example` como `.env` y completá lo que necesites:

- `MONGODB_URI`: solo si preferís MongoDB en lugar de SQLite.
- `LUX_API_URL`: opcional, cambia la base de LuxInfinity. Por defecto usa `https://luxinfinity.vercel.app`.

Las descargas y búsquedas salen todas de [LuxInfinity](https://luxinfinity.vercel.app), que es gratuita y no pide clave.

## 📲 Vincular WhatsApp

Al iniciar por primera vez, seguí el código que muestra la terminal. En WhatsApp, abrí **Dispositivos vinculados → Vincular un dispositivo → Vincular con número de teléfono** e ingresá ese código. Es temporal: no lo compartas.

La sesión se guarda en `ZenSessions/`. Si el proceso se reinicia, ZenBot puede volver a conectarse usando esos datos. Cada subbot tiene su propia carpeta ahí y, cuando WhatsApp invalida una sesión, esa carpeta se borra y hay que vincular el subbot de nuevo.

## 🗃️ Base de datos

Por defecto se usa SQLite y el archivo se crea en `lib/database/sqlite/zenbot.sqlite`. Si preferís MongoDB, copiá `.env-example` como `.env` y completá `MONGODB_URI`.

Para SQLite, ZenBot usa `node:sqlite` (incluido en Node 22.5 o superior) y recién si no está disponible prueba con `better-sqlite3`. En Termux conviene Node 22.5+: así no hace falta compilar nada nativo. Si MongoDB está configurado pero no conecta, el bot avisa por consola y sigue con SQLite local.

Si MongoDB no conecta, el adaptador puede continuar con SQLite. Revisá qué motor está activo antes de dar por hecho dónde quedaron los datos. Guardá una copia de seguridad de la base y no arranques dos instancias usando el mismo directorio de sesión.

## 🧩 Estructura del proyecto

```text
zen.js              arranque del bot
soul.js             carga y despacho de comandos
zen.config.js       configuración de la instalación
lib/core/           renderer, contexto, permisos y resolución de objetivos
lib/services/       LuxInfinity, IA, sesiones y subbots
lib/scraping/       scrapers locales, respaldos y endpoints +18
lib/media/          stickers, buffers y tarjetas HTML
lib/messaging/      interacciones, diálogos, catálogo y estilos de texto
lib/game/           pesca, títulos, armas, bolsa y mercado de pulgas
lib/runtime/        avisos, llamadas, sockets y tareas de fondo
lib/database/       adaptador SQLite y MongoDB
comandos/           los comandos, agrupados por categoría
assets/             imágenes del README y de las tarjetas
```

<details>
<summary><b>Detalles técnicos: Zyrix, botones, stickers y tipografía</b></summary>

ZenBot no mantiene una copia propia del protocolo: usa [Zyrix](https://github.com/Axelix09/zyrix) instalado desde GitHub y todo el parseo de mensajes, identidades LID/PN, grupos y perfil, botones, álbumes, descargas y reconexión vienen de la biblioteca. Lo único propio es `lib/runtime/socket-setup.js`, que envuelve el socket para aplicar la tipografía, los emojis de temporada, el fallback numerado de botones y el modo de instancia que lee `.code`.

Los botones nativos están apagados en todo el bot: WhatsApp rechaza los de las cuentas que no son Business y el mensaje se pierde o llega vacío. Todo menú sale como texto con la lista numerada y se responde con el número.

Los stickers con sonido (`!sa` / `!saudio`) usan el campo `audioMessage` del `StickerMessage`, que Zyrix ya incluye en su protobuf. Se envían con `sendAudioSticker`, sin parches sobre `node_modules`.

Los packs de stickers (`!pack` / `!paquete`) usan `StickerPackMessage` (campo 86 de `Message`), que el protobuf de Zyrix ya trae completo. ZenBot arma un ZIP con los WebP y la portada, lo cifra con las claves `WhatsApp Sticker Pack Keys`, lo sube con `uploadEncryptedMedia` y manda la tarjeta del pack con nombre y autor. Se usa respondiendo a un sticker, una imagen, un video o un álbum completo, con `pack Mi pack | Mi nombre`; los elementos de un álbum se agrupan por `messageContextInfo.messageAssociation`. El máximo es de 30 stickers, cada uno de hasta 1 MiB, y los videos necesitan `ffmpeg` para convertirse. Si la subida del pack o de su portada falla, el bot avisa cuál falló y manda los stickers sueltos en su lugar.

Todos los mensajes que salen a WhatsApp pasan por `sock.sendMessage`, así que la tipografía se aplica en un solo lugar: `lib/messaging/text.js` convierte los títulos `『 … 』` y el nombre del comando en letras grandes, y el resto del texto en letras pequeñas. Respeta enlaces, menciones y comandos (`%play`, `/menu`) para que sigan funcionando. Los textos que ya vienen con esas letras no se tocan, así que se puede seguir escribiendo normal en los comandos.

</details>

## 🌐 Canal, comunidad y API

- **Canal de WhatsApp:** novedades y avisos de ZenBot en [el canal oficial](https://whatsapp.com/channel/0029Vb6OR9O2v1IvoXO5oT2c).
- **Comunidad de WhatsApp:** entrá a la [comunidad](https://chat.whatsapp.com/EvpkXAuDcCvJuU8HJT1n6V) para ayuda, ideas y charla con otros usuarios.
- **API de descargas:** [LuxInfinity](https://luxinfinity.vercel.app/) es la fuente principal de ZenBot para bajar y buscar contenido: YouTube, TikTok, Instagram, X, Facebook, Threads, Pinterest, Drive, MediaFire, Deezer, APKs, letras y el catálogo +18. Es gratuita, pública y no necesita clave, y sus endpoints están en el [panel](https://luxinfinity.vercel.app/dashboard). Cuando un servicio no responde, varios comandos caen a los scrapers locales de `lib/scraping/`; las descargas de YouTube y TikTok dependen únicamente de LuxInfinity.

## 🌐 Portal de sub-bots y panel administrativo

El comando `.code` distingue el socket principal de los sub-bots mediante un modo explícito de instancia, no por la presencia de credenciales o variables de entorno. En una instalación independiente, `.code` genera con Zyrix un código real de vinculación y lo envía al chat; el flujo local respeta los límites y sesiones de sub-bots de esa instalación. En un socket `managed-subbot`, `.code` dirige al portal oficial [luxinfinity.vercel.app/zenbot](https://luxinfinity.vercel.app/zenbot), que conserva la administración centralizada.

El servicio interno de ZenBot atiende al portal y al panel privado `/admin` (resumen, sub-bots, sesiones, límites, recursos de Akirax, configuración y registros). Se levanta junto al bot cuando existen `ZENBOT_SERVICE_TOKEN` o `ZENBOT_ADMIN_PASSWORD`; para correrlo solo, usá `npm run service`. La API Client de Akirax se consulta únicamente desde el backend.

Las variables de entorno, las rutas de Pterodactyl verificadas, los límites aplicados y las pruebas están en [docs/INTEGRACION-LUXINFINITY-ZENBOT.md](docs/INTEGRACION-LUXINFINITY-ZENBOT.md). El portal público vive en el repositorio de LuxInfinity: `public/zenbot.html` y `routes/zenbot.js`.

## 🛡️ Antes de dejarlo corriendo

- No compartas `ZenSessions/`: contiene la autenticación de WhatsApp.
- Mantené tus números de propietario en tu `zen.config.js` local y no publiques ese archivo con valores personales.
- Usá las herramientas administrativas solo con cuentas de confianza.
- Si no querés habilitar contenido para adultos, desactivá `nsfwEnabled` en `zen.config.js`.
- El comando `.get` admite URLs públicas, valida redirecciones y limita las descargas multimedia a 100 MiB.

El `.gitignore` excluye `.env`, sesiones, temporales y bases SQLite para ayudar a evitar subidas accidentales.

## 📄 Licencia

ZenBot se distribuye bajo **GPL-3.0-only**. Consultá el archivo `LICENSE` incluido en el repositorio.

---

<p align="center">
  <a href="https://github.com/Axelix09/ZenBot"><img src="https://github-readme-stats.vercel.app/api/pin/?username=Axelix09&repo=ZenBot&theme=tokyonight&show_owner=true" alt="ZenBot en GitHub"></a>
</p>

<p align="center">
  ₍ᐢ..ᐢ₎ hecho con cariño por Axelix09 ୨୧
</p>
