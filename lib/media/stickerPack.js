import crypto from 'crypto';
import webp from 'node-webpmux';
import {
  hkdf,
  generateMessageID,
  generateWAMessageFromContent,
  unixTimestampSeconds
} from 'baileys';
import { sharp, hasSharp } from './imaging.js';

export const MAX_STICKERS = 30;

const MAX_PESO_STICKER = 1024 * 1024;
const CABECERA_ZIP = 30;
const CABECERA_CENTRAL = 46;
const FIN_CENTRAL = 22;

const INFO_ZIP = 'WhatsApp Sticker Pack Keys';
const INFO_PORTADA = 'WhatsApp Sticker Pack Thumbnail Keys';

const ASOCIACION_ALBUM = 1;
const VIGENCIA_ALBUM = 60 * 60 * 1000;
const MAX_ALBUMES = 60;
const MAX_RECIENTES = 300;
const VENTANA_ALBUM = 2500;

const TABLA_CRC = (() => {
  const tabla = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let actual = i;
    for (let k = 0; k < 8; k++) {
      actual = actual & 1 ? 0xedb88320 ^ (actual >>> 1) : actual >>> 1;
    }
    tabla[i] = actual >>> 0;
  }
  return tabla;
})();

const crc32 = (buffer) => {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc = TABLA_CRC[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const crearZip = (entradas) => {
  const partes = [];
  const central = [];
  let desplazamiento = 0;

  for (const { nombre, datos } of entradas) {
    const nombreBuffer = Buffer.from(nombre, 'utf8');
    const contenido = Buffer.isBuffer(datos) ? datos : Buffer.from(datos);
    const crc = crc32(contenido);

    // método store, sin fechas ni atributos: los ceros ya vienen de Buffer.alloc
    const local = Buffer.alloc(CABECERA_ZIP);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(contenido.length, 18);
    local.writeUInt32LE(contenido.length, 22);
    local.writeUInt16LE(nombreBuffer.length, 26);

    const cabecera = Buffer.alloc(CABECERA_CENTRAL);
    cabecera.writeUInt32LE(0x02014b50, 0);
    cabecera.writeUInt16LE(20, 4);
    cabecera.writeUInt16LE(20, 6);
    cabecera.writeUInt16LE(0x0800, 8);
    cabecera.writeUInt32LE(crc, 16);
    cabecera.writeUInt32LE(contenido.length, 20);
    cabecera.writeUInt32LE(contenido.length, 24);
    cabecera.writeUInt16LE(nombreBuffer.length, 28);
    cabecera.writeUInt32LE(desplazamiento, 42);

    partes.push(local, nombreBuffer, contenido);
    central.push(cabecera, nombreBuffer);
    desplazamiento += local.length + nombreBuffer.length + contenido.length;
  }

  const centralBuffer = Buffer.concat(central);
  const fin = Buffer.alloc(FIN_CENTRAL);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(entradas.length, 8);
  fin.writeUInt16LE(entradas.length, 10);
  fin.writeUInt32LE(centralBuffer.length, 12);
  fin.writeUInt32LE(desplazamiento, 16);

  return Buffer.concat([...partes, centralBuffer, fin]);
};

const clavesDeMedia = async (mediaKey, info) => {
  const expandido = await hkdf(mediaKey, 112, { info });
  return {
    iv: expandido.slice(0, 16),
    cipherKey: expandido.slice(16, 48),
    macKey: expandido.slice(48, 80)
  };
};

const cifrar = async (datos, info, mediaKey) => {
  const { iv, cipherKey, macKey } = await clavesDeMedia(mediaKey, info);
  const aes = crypto.createCipheriv('aes-256-cbc', cipherKey, iv);
  const cifrado = Buffer.concat([aes.update(datos), aes.final()]);
  const mac = crypto.createHmac('sha256', macKey).update(iv).update(cifrado).digest().slice(0, 10);
  const archivo = Buffer.concat([cifrado, mac]);

  return {
    mediaKey,
    archivo,
    fileSha256: crypto.createHash('sha256').update(datos).digest(),
    fileEncSha256: crypto.createHash('sha256').update(archivo).digest(),
    fileLength: datos.length
  };
};

const hashDeSubida = (hash) => hash.toString('base64')
  .replace(/\+/g, '-')
  .replace(/\//g, '_')
  .replace(/=+$/, '');

const subir = async (sock, media, rutas) => {
  const token = hashDeSubida(media.fileEncSha256);
  let ultimoError;

  for (const ruta of rutas) {
    let conexion;
    try {
      conexion = await sock.refreshMediaConn(true);
    } catch (error) {
      ultimoError = error;
      continue;
    }

    for (const { hostname } of conexion.hosts || []) {
      try {
        const auth = encodeURIComponent(conexion.auth);
        const url = `https://${hostname}/mms/${ruta}/${token}?auth=${auth}&token=${token}`;
        const respuesta = await fetch(url, {
          method: 'POST',
          body: media.archivo,
          headers: {
            'Content-Type': 'application/octet-stream',
            Origin: 'https://web.whatsapp.com'
          },
          signal: AbortSignal.timeout(60000)
        });
        const texto = await respuesta.text();
        let datos;
        try {
          datos = JSON.parse(texto);
        } catch {
          datos = null;
        }
        const directPath = datos?.direct_path || datos?.directPath;
        if (directPath) return { directPath };
        ultimoError = new Error(`subida ${ruta} HTTP ${respuesta.status}: ${texto.slice(0, 160)}`);
      } catch (error) {
        ultimoError = error;
      }
    }
  }

  throw ultimoError || new Error('no pude subir el pack a WhatsApp');
};

const subirParte = async (sock, media, rutas, parte) => {
  try {
    return await subir(sock, media, rutas);
  } catch (error) {
    const fallo = new Error(`no se pudo subir ${parte}: ${error?.message || error}`);
    fallo.parte = parte;
    throw fallo;
  }
};

const esAnimado = (buffer) => buffer.includes('ANIM');

const exifDePack = ({ packId, nombre, autor, emojis }) => {
  const json = {
    'sticker-pack-id': packId,
    'sticker-pack-name': nombre,
    'sticker-pack-publisher': autor,
    emojis: emojis?.length ? emojis : ['📦']
  };
  const atributos = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00,
    0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00
  ]);
  const cuerpo = Buffer.from(JSON.stringify(json), 'utf8');
  const exif = Buffer.concat([atributos, cuerpo]);
  exif.writeUIntLE(cuerpo.length, 14, 4);
  return exif;
};

const conExif = async (buffer, pack) => {
  try {
    const imagen = new webp.Image();
    await imagen.load(buffer);
    imagen.exif = exifDePack(pack);
    return await imagen.save(null);
  } catch {
    return buffer;
  }
};

const portadaDelPack = async (buffer) => sharp(buffer, { animated: false })
  .resize(252, 252, { fit: 'cover', position: 'centre' })
  .jpeg({ quality: 80 })
  .toBuffer();

const miniaturaDelPack = async (buffer) => sharp(buffer, { animated: false })
  .resize(252, 252, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png({ compressionLevel: 9 })
  .toBuffer();

const recortar = (texto, limite = 60) => {
  const limpio = String(texto || '').replace(/\s+/g, ' ').trim();
  return limpio.length > limite ? `${limpio.slice(0, limite - 1)}…` : limpio;
};

export async function sendStickerPack(sock, jid, { stickers, nombre, autor, quoted, contextInfo } = {}) {
  if (!Array.isArray(stickers) || !stickers.length) {
    throw new Error('el pack necesita al menos un sticker');
  }
  if (!hasSharp()) {
    throw new Error('para el pack necesito sharp instalado (portada y miniaturas)');
  }

  const packId = generateMessageID();
  const nombrePack = recortar(nombre) || 'Pack de ZenBot';
  const autorPack = recortar(autor) || 'ZenBot';

  const archivos = [];
  const metadatos = [];

  for (let i = 0; i < stickers.length && archivos.length < MAX_STICKERS; i++) {
    const sticker = Buffer.isBuffer(stickers[i]) ? stickers[i] : Buffer.from(stickers[i] || []);
    if (!sticker.length) continue;
    const final = await conExif(sticker, { packId, nombre: nombrePack, autor: autorPack });
    if (final.length > MAX_PESO_STICKER) continue;
    const nombreArchivo = `${String(archivos.length).padStart(2, '0')}.webp`;
    archivos.push({ nombre: nombreArchivo, datos: final });
    metadatos.push({
      fileName: nombreArchivo,
      isAnimated: esAnimado(final),
      emojis: ['📦'],
      accessibilityLabel: '',
      isLottie: false,
      mimetype: 'image/webp'
    });
  }

  if (!archivos.length) throw new Error('ningún sticker entró en el pack (peso o formato)');

  const nombreMiniatura = `${packId}.png`;
  const miniatura = await miniaturaDelPack(archivos[0].datos);
  const zip = crearZip([...archivos, { nombre: nombreMiniatura, datos: miniatura }]);

  const portada = await portadaDelPack(archivos[0].datos);
  const mediaKey = crypto.randomBytes(32);
  const zipCifrado = await cifrar(zip, INFO_ZIP, mediaKey);
  const portadaCifrada = await cifrar(portada, INFO_PORTADA, mediaKey);

  const [zipSubido, portadaSubida] = await Promise.all([
    subirParte(sock, zipCifrado, ['sticker-pack', 'sticker'], 'el ZIP del pack'),
    subirParte(sock, portadaCifrada, ['thumbnail-sticker-pack', 'image'], 'la portada del pack')
  ]);

  const stickerPackMessage = {
    stickerPackId: packId,
    name: nombrePack,
    publisher: autorPack,
    stickers: metadatos,
    fileLength: zipCifrado.fileLength,
    fileSha256: zipCifrado.fileSha256,
    fileEncSha256: zipCifrado.fileEncSha256,
    mediaKey,
    directPath: zipSubido.directPath,
    caption: `${nombrePack} · ${metadatos.length} stickers`,
    packDescription: `Pack armado con ZenBot`,
    mediaKeyTimestamp: unixTimestampSeconds(),
    trayIconFileName: nombreMiniatura,
    thumbnailDirectPath: portadaSubida.directPath,
    thumbnailSha256: portadaCifrada.fileSha256,
    thumbnailEncSha256: portadaCifrada.fileEncSha256,
    thumbnailHeight: 252,
    thumbnailWidth: 252,
    imageDataHash: crypto.createHash('sha256').update(portada).digest('base64'),
    stickerPackSize: zipCifrado.fileLength,
    stickerPackOrigin: 2
  };

  if (contextInfo) stickerPackMessage.contextInfo = contextInfo;

  const mensaje = generateWAMessageFromContent(jid, { stickerPackMessage }, {
    userJid: sock.user?.id,
    quoted,
    messageId: packId
  });

  await sock.relayMessage(jid, mensaje.message, { messageId: mensaje.key.id });

  return {
    nombre: nombrePack,
    autor: autorPack,
    total: metadatos.length
  };
}

const unwrap = (message) => {
  let actual = message;
  for (let i = 0; i < 5 && actual; i++) {
    const envoltorio = ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'documentWithCaptionMessage']
      .find((clave) => actual[clave]?.message);
    if (!envoltorio) break;
    actual = actual[envoltorio].message;
  }
  return actual || {};
};

const MEDIOS = ['imageMessage', 'videoMessage', 'stickerMessage'];

const tipoDeMedia = (message) => {
  const cuerpo = unwrap(message);
  return MEDIOS.find((clave) => cuerpo[clave]) || null;
};

export const mediaDelMensaje = (msg) => {
  const tipo = tipoDeMedia(msg?.message);
  return tipo ? { key: msg.key, message: msg.message, tipo } : null;
};

const asociacionDeAlbum = (message) => {
  const cuerpo = unwrap(message);
  const asociacion = cuerpo.messageContextInfo?.messageAssociation;
  if (asociacion?.associationType !== ASOCIACION_ALBUM) return null;
  const id = asociacion.parentMessageKey?.id;
  return id ? { parentId: id, parentKey: asociacion.parentMessageKey } : null;
};

const albumes = new Map();
const indiceAlbumes = new Map();
const recientes = new Map();

const limpiar = (ahora = Date.now()) => {
  for (const [id, album] of albumes) {
    if (ahora - album.at > VIGENCIA_ALBUM) {
      for (const itemId of album.items.keys()) indiceAlbumes.delete(itemId);
      albumes.delete(id);
    }
  }

  if (albumes.size > MAX_ALBUMES) {
    const orden = [...albumes.entries()].sort((a, b) => a[1].at - b[1].at);
    for (const [id, album] of orden.slice(0, albumes.size - MAX_ALBUMES)) {
      for (const itemId of album.items.keys()) indiceAlbumes.delete(itemId);
      albumes.delete(id);
    }
  }

  if (recientes.size > MAX_RECIENTES) {
    const orden = [...recientes.entries()].sort((a, b) => a[1].at - b[1].at);
    for (const [id] of orden.slice(0, recientes.size - MAX_RECIENTES)) recientes.delete(id);
  }
};

export const trackAlbumMessage = (msg) => {
  try {
    const chat = msg?.key?.remoteJid;
    const id = msg?.key?.id;
    if (!chat || !id || !msg.message) return;

    const cuerpo = unwrap(msg.message);
    const ahora = Date.now();
    const autor = msg.key.participant || (msg.key.fromMe ? 'bot' : chat);

    if (cuerpo.albumMessage) {
      albumes.set(id, {
        chat,
        at: ahora,
        items: albumes.get(id)?.items || new Map()
      });
    }

    const tipo = tipoDeMedia(msg.message);
    if (!tipo || tipo === 'stickerMessage') return;

    recientes.set(id, { key: msg.key, message: msg.message, tipo, at: ahora, autor, chat });
    limpiar(ahora);

    const enlace = asociacionDeAlbum(msg.message);
    if (!enlace) return;

    let album = albumes.get(enlace.parentId);
    if (!album || album.chat !== chat) {
      album = { chat, at: ahora, items: new Map() };
      albumes.set(enlace.parentId, album);
    }

    album.at = ahora;
    album.items.set(id, { key: msg.key, message: msg.message, tipo, at: ahora });
    indiceAlbumes.set(id, enlace.parentId);
  } catch {}
};

export const collectAlbumMedia = (quoted) => {
  const id = quoted?.key?.id;
  if (!id) return [];

  const album = albumes.get(indiceAlbumes.get(id) || id);
  if (album?.items?.size) {
    return [...album.items.values()].sort((a, b) => a.at - b.at);
  }

  const reciente = recientes.get(id);
  if (!reciente) {
    const tipo = tipoDeMedia(quoted.message);
    return tipo ? [{ key: quoted.key, message: quoted.message, tipo }] : [];
  }

  const cercanos = [...recientes.values()]
    .filter((item) => item.chat === reciente.chat
      && item.autor === reciente.autor
      && Math.abs(item.at - reciente.at) <= VENTANA_ALBUM)
    .sort((a, b) => a.at - b.at);

  return cercanos.length > 1 ? cercanos : [reciente];
};

export const albumTracker = {
  before: (msg) => trackAlbumMessage(msg)
};
