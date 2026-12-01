import { writeFile, readFile, unlink } from 'fs/promises';
import path from 'path';
import { tmpdir } from 'os';
import { randomUUID } from 'crypto';
import { spawn } from 'child_process';
import { fileTypeFromBuffer } from 'file-type';
import { generateMessageIDV2, generateWAMessageFromContent, prepareWAMessageMedia, proto } from 'baileys';
import { hasFFmpeg } from './sticker.js';

// WhatsApp reproduce clips de hasta 10 s en los stickers con sonido.
export const DURACION_MAXIMA = 10;
export const AUDIO_MIMETYPE = 'audio/ogg; codecs=opus';
// El cliente deja de reproducir cerca de 1 MB; 950 KB deja margen.
export const AUDIO_MAX_BYTES = 950_000;
export const STICKER_MAX_BYTES = 1_000_000;

const FFMPEG_TIMEOUT_MS = 30000;
const BITRATES_OPUS = [32, 24, 16];

const correr = (args, { timeout = FFMPEG_TIMEOUT_MS } = {}) =>
  new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let salida = '';
    let terminado = false;
    const timer = setTimeout(() => {
      terminado = true;
      ffmpeg.kill('SIGKILL');
      reject(new Error('ffmpeg tardó demasiado; probá con un archivo más corto'));
    }, timeout);

    ffmpeg.stderr.on('data', (chunk) => { salida += chunk.toString(); });
    ffmpeg.on('error', () => {
      if (terminado) return;
      terminado = true;
      clearTimeout(timer);
      reject(new Error('ffmpeg no está instalado'));
    });
    ffmpeg.on('close', (code) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(timer);
      code === 0
        ? resolve(salida)
        : reject(new Error(`ffmpeg (${code}): ${salida.slice(-300)}`));
    });
  });

/** Duración en segundos según el encabezado del contenedor; null si no se puede leer. */
const duracionDeArchivo = (archivo) =>
  new Promise((resolve) => {
    const ffmpeg = spawn('ffmpeg', ['-hide_banner', '-i', archivo], { stdio: ['ignore', 'ignore', 'pipe'] });
    let salida = '';
    let terminado = false;
    const timer = setTimeout(() => {
      terminado = true;
      ffmpeg.kill('SIGKILL');
      resolve(null);
    }, 15000);

    ffmpeg.stderr.on('data', (chunk) => { salida += chunk.toString(); });
    ffmpeg.on('error', () => {
      if (terminado) return;
      terminado = true;
      clearTimeout(timer);
      resolve(null);
    });
    ffmpeg.on('close', () => {
      if (terminado) return;
      terminado = true;
      clearTimeout(timer);
      const m = /Duration:\s*(\d+):(\d+):(\d+)\.(\d+)/.exec(salida);
      if (!m) return resolve(null);
      resolve(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(`0.${m[4]}`));
    });
  });

const escribirTemporal = async (buffer, extension) => {
  const archivo = path.join(tmpdir(), `${randomUUID()}${extension || ''}`);
  await writeFile(archivo, buffer);
  return archivo;
};

const extensionDeBuffer = async (buffer) => {
  const tipo = await fileTypeFromBuffer(buffer).catch(() => null);
  return tipo?.ext ? `.${tipo.ext}` : '';
};

const esOgg = (buffer) => Buffer.isBuffer(buffer) && buffer.subarray(0, 4).toString('latin1') === 'OggS';

export const esWebpAnimado = (buffer) =>
  Buffer.isBuffer(buffer)
  && buffer.length > 30
  && buffer.subarray(0, 4).toString('latin1') === 'RIFF'
  && buffer.indexOf('ANMF') !== -1;

export const soportaStickerConAudio = () =>
  Boolean(proto?.Message?.StickerMessage?.prototype && 'audioMessage' in proto.Message.StickerMessage.prototype)
  && Boolean(proto?.Message?.prototype && 'audioStickerMessage' in proto.Message.prototype);

/** Duración real de cualquier media (video, audio, webp animado). */
export async function duracionDeMedia(buffer) {
  if (!(await hasFFmpeg())) return null;
  const archivo = await escribirTemporal(buffer, await extensionDeBuffer(buffer));
  try {
    return await duracionDeArchivo(archivo);
  } finally {
    await unlink(archivo).catch(() => {});
  }
}

const leerUint24 = (buffer, offset) => buffer[offset] | (buffer[offset + 1] << 8) | (buffer[offset + 2] << 16);

/**
 * Lee el contenedor WebP a mano: ffmpeg informa la duración de un webp animado
 * como N/A, y con eso el audio quedaba desalineado del largo real del sticker.
 */
export function infoWebp(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 20) return null;
  if (buffer.subarray(0, 4).toString('latin1') !== 'RIFF' || buffer.subarray(8, 12).toString('latin1') !== 'WEBP') return null;

  let offset = 12;
  let frames = 0;
  let duracionMs = 0;
  let width = 0;
  let height = 0;
  let loop = 0;
  let animated = false;

  while (offset + 8 <= buffer.length) {
    const fourcc = buffer.subarray(offset, offset + 4).toString('latin1');
    const size = buffer.readUInt32LE(offset + 4);
    const payload = offset + 8;
    if (payload + size > buffer.length) break;

    if (fourcc === 'ANIM') {
      animated = true;
      if (size >= 6) loop = buffer.readUInt16LE(payload + 4);
    } else if (fourcc === 'ANMF') {
      animated = true;
      frames += 1;
      if (size >= 16) duracionMs += leerUint24(buffer, payload + 12);
    } else if (fourcc === 'VP8X' && size >= 10) {
      width = leerUint24(buffer, payload + 4) + 1;
      height = leerUint24(buffer, payload + 7) + 1;
    } else if (fourcc === 'VP8 ' && size >= 10 && !width) {
      width = buffer.readUInt16LE(payload + 6) & 0x3fff;
      height = buffer.readUInt16LE(payload + 8) & 0x3fff;
    }

    offset = payload + size + (size % 2);
  }

  return { animated, frames, duracion: duracionMs / 1000, width, height, loop };
}

export const duracionDeWebp = async (buffer) => {
  const info = infoWebp(buffer);
  if (info?.animated && info.duracion > 0) return info.duracion;
  return duracionDeMedia(buffer);
};

/**
 * Convierte cualquier audio o video a Ogg/Opus mono para el sticker.
 * - Detecta el contenedor real del buffer (antes se forzaba .ogg y un mp3
 *   escrito como .ogg fallaba o producía basura).
 * - Codifica en dos pasadas (estéreo 64 k -> mono 32 k): es lo que reproduce
 *   de forma confiable en el teléfono.
 * - Baja el bitrate hasta entrar en el límite de tamaño del cliente.
 */
export async function audioOpusDesdeMedia(buffer, { duracion = DURACION_MAXIMA } = {}) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error('el audio quedó vacío');

  if (!(await hasFFmpeg())) {
    if (esOgg(buffer)) return { audio: buffer, duracion: Math.max(1, Math.round(duracion)) };
    throw new Error('ffmpeg no está instalado');
  }

  const extension = await extensionDeBuffer(buffer);
  const entrada = await escribirTemporal(buffer, extension);
  const intermedio = path.join(tmpdir(), `${randomUUID()}.ogg`);
  const salida = path.join(tmpdir(), `${randomUUID()}.ogg`);

  try {
    const origen = await duracionDeArchivo(entrada);
    const limite = Math.max(0.5, Math.min(duracion, origen ?? duracion));

    // Pasada 1: decodifica cualquier fuente y la pasa a Opus estéreo.
    await correr([
      '-hide_banner', '-loglevel', 'error', '-y',
      '-i', entrada,
      '-map', '0:a:0', '-vn', '-sn', '-dn',
      '-t', limite.toFixed(3),
      '-ac', '2', '-ar', '48000',
      '-c:a', 'libopus', '-b:a', '64k', '-application', 'audio',
      '-f', 'ogg', intermedio
    ]);

    // Pasada 2: mono, bitrate bajo y sin carátulas ni pistas extra.
    let audio = null;
    let ultimoError = null;

    for (const kbps of BITRATES_OPUS) {
      try {
        await correr([
          '-hide_banner', '-loglevel', 'error', '-y',
          '-i', intermedio,
          '-map', '0:a:0', '-vn', '-sn', '-dn',
          '-ac', '1', '-ar', '48000',
          '-c:a', 'libopus', '-b:a', `${kbps}k`, '-application', 'audio',
          '-map_metadata', '-1',
          '-f', 'ogg', salida
        ]);
        audio = await readFile(salida);
        if (!audio.length) throw new Error('el audio quedó vacío');
        if (audio.length <= AUDIO_MAX_BYTES) break;
      } catch (error) {
        ultimoError = error;
        audio = null;
      } finally {
        await unlink(salida).catch(() => {});
      }
    }

    if (!audio) throw ultimoError || new Error('no pude codificar el audio');
    if (audio.length > AUDIO_MAX_BYTES) {
      throw new Error(`el audio pesa ${Math.round(audio.length / 1024)} KB y el máximo es ${Math.round(AUDIO_MAX_BYTES / 1024)} KB; probá con un audio más corto`);
    }

    return { audio, duracion: Math.max(1, Math.round(limite)) };
  } finally {
    await unlink(entrada).catch(() => {});
    await unlink(intermedio).catch(() => {});
    await unlink(salida).catch(() => {});
  }
}


// Stickers sonoros que ya vio el bot. WhatsApp no siempre manda el audio en el
// mensaje citado, así que se guarda para poder extraerlo igual desde `saa`.
const CACHE_MAX = 120;
const CACHE_AUDIO_MAX_BYTES = 4 * 1024 * 1024;
const stickersSonoros = new Map();
const indicePorSticker = new Map();

const CAPAS_STICKER = [
  'ephemeralMessage',
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension',
  'documentWithCaptionMessage',
  'deviceSentMessage',
  'editedMessage',
  'groupStatusMessage',
  'groupStatusMessageV2',
  'associatedChildMessage',
  'audioStickerMessage'
];

const hashDeSticker = (sticker) => {
  const nodo = sticker?.fileSha256 ? sticker : stickerMessageDe(sticker);
  return Buffer.isBuffer(nodo?.fileSha256) ? nodo.fileSha256.toString('hex') : null;
};

const limpiarCache = () => {
  while (stickersSonoros.size > CACHE_MAX) {
    stickersSonoros.delete(stickersSonoros.keys().next().value);
  }

  let total = 0;
  for (const entrada of stickersSonoros.values()) total += entrada.audio?.length || 0;
  for (const [clave, entrada] of stickersSonoros) {
    if (total <= CACHE_AUDIO_MAX_BYTES) break;
    total -= entrada.audio?.length || 0;
    stickersSonoros.delete(clave);
  }
};

export const recordarStickerSonoro = (id, stickerMessage, audio = null) => {
  if (!id || !stickerMessage?.audioMessage) return;
  const hash = hashDeSticker(stickerMessage);
  const previo = stickersSonoros.get(id);
  stickersSonoros.delete(id);
  stickersSonoros.set(id, {
    audioMessage: stickerMessage.audioMessage,
    seconds: stickerMessage.audioMessage.seconds || previo?.seconds || null,
    audio: Buffer.isBuffer(audio) && audio.length ? audio : (previo?.audio || null)
  });
  if (hash) indicePorSticker.set(hash, id);
  limpiarCache();
};

/** Busca el sticker dentro del mensaje, atravesando los envoltorios de WhatsApp. */
export const stickerMessageDe = (message, profundidad = 0) => {
  if (!message || typeof message !== 'object' || profundidad > 8) return null;
  if (message.stickerMessage) return message.stickerMessage;

  for (const capa of CAPAS_STICKER) {
    const interno = message[capa]?.message;
    if (!interno) continue;
    const encontrado = stickerMessageDe(interno, profundidad + 1);
    if (encontrado) return encontrado;
  }

  return null;
};

export const stickerSonoroDe = (message) => {
  const sticker = stickerMessageDe(message);
  return sticker?.audioMessage ? { sticker, audioMessage: sticker.audioMessage } : null;
};

export const recordarStickerDeMensaje = (id, message, audio = null) => {
  const sticker = stickerMessageDe(message);
  if (sticker) recordarStickerSonoro(id, sticker, audio);
};

export const stickerSonoroRecordado = (id, sticker = null) => {
  if (id) {
    const directo = stickersSonoros.get(id);
    if (directo) return directo;
  }

  const hash = hashDeSticker(sticker);
  const porHash = hash ? indicePorSticker.get(hash) : null;
  return (porHash && stickersSonoros.get(porHash)) || null;
};

let colaDeEnvio = Promise.resolve();

const enSerie = (tarea) => {
  const siguiente = colaDeEnvio.then(tarea, tarea);
  colaDeEnvio = siguiente.then(() => {}, () => {});
  return siguiente;
};

/**
 * WhatsApp manda el sticker sonoro envuelto en Message.audioStickerMessage
 * (campo 134) y Baileys sigue codificando el sticker "suelto" (campo 26).
 * El servidor reenvía el nodo como sticker igual, así que se codifica como
 * sticker normal y acá se reescribe al envoltorio que espera el cliente.
 */
const relayStickerSonoro = (conn, jid, contenido, messageId) =>
  enSerie(async () => {
    const encodeOriginal = proto.Message.encode;
    let envolviendo = 0;

    proto.Message.encode = function encode(m, w) {
      if (envolviendo === 0 && m?.stickerMessage?.audioMessage && !m.audioStickerMessage) {
        const interior = proto.Message.create({ stickerMessage: m.stickerMessage });
        const envuelto = proto.Message.create({ audioStickerMessage: { message: interior } });
        envolviendo += 1;
        try {
          return encodeOriginal.call(this, envuelto, w);
        } finally {
          envolviendo -= 1;
        }
      }
      return encodeOriginal.call(this, m, w);
    };

    try {
      return await conn.relayMessage(jid, contenido, { messageId });
    } finally {
      proto.Message.encode = encodeOriginal;
    }
  });

export async function sendStickerWithAudio(conn, jid, { sticker, audio, seconds, quoted, contextInfo = {}, animated = true }) {
  if (!soportaStickerConAudio()) {
    throw new Error('tu Baileys no tiene los campos de audio; corré node tools/parche-sticker-audio.mjs y reiniciá el bot');
  }
  if (!Buffer.isBuffer(sticker) || !sticker.length) throw new Error('el sticker quedó vacío');
  if (!Buffer.isBuffer(audio) || !audio.length) throw new Error('el audio quedó vacío');
  if (sticker.length > STICKER_MAX_BYTES) {
    throw new Error(`el sticker pesa ${Math.round(sticker.length / 1024)} KB y el máximo es ${Math.round(STICKER_MAX_BYTES / 1024)} KB`);
  }
  if (audio.length > AUDIO_MAX_BYTES) {
    throw new Error(`el audio pesa ${Math.round(audio.length / 1024)} KB y el máximo es ${Math.round(AUDIO_MAX_BYTES / 1024)} KB`);
  }
  if (!animated || !esWebpAnimado(sticker)) {
    throw new Error('WhatsApp solo reproduce el audio de un sticker animado');
  }

  const segundos = Math.min(Math.max(Math.round(seconds || DURACION_MAXIMA), 1), DURACION_MAXIMA);

  const [mediaSticker, mediaAudio] = await Promise.all([
    prepareWAMessageMedia({ sticker, isAnimated: true, width: 512, height: 512 }, { upload: conn.waUploadToServer }),
    prepareWAMessageMedia(
      { audio, mimetype: AUDIO_MIMETYPE, ptt: false, seconds: segundos },
      { upload: conn.waUploadToServer }
    )
  ]);

  const audioSubido = mediaAudio?.audioMessage;
  if (!audioSubido?.url || !audioSubido?.mediaKey || !audioSubido?.fileEncSha256 || !audioSubido?.fileSha256) {
    throw new Error('WhatsApp no devolvió las claves del audio; probá de nuevo');
  }

  const audioMessage = proto.Message.AudioMessage.create({
    url: audioSubido.url,
    directPath: audioSubido.directPath,
    mimetype: AUDIO_MIMETYPE,
    fileSha256: audioSubido.fileSha256,
    fileLength: audioSubido.fileLength,
    mediaKey: audioSubido.mediaKey,
    fileEncSha256: audioSubido.fileEncSha256,
    mediaKeyTimestamp: audioSubido.mediaKeyTimestamp || Math.floor(Date.now() / 1000),
    seconds: segundos,
    ptt: false
  });

  const stickerMessage = {
    ...mediaSticker.stickerMessage,
    isAnimated: true,
    width: 512,
    height: 512,
    audioMessage,
    contextInfo
  };

  const stickerBytes = proto.Message.StickerMessage.encode(stickerMessage).finish();
  if (!Buffer.from(stickerBytes).includes(Buffer.from([0xd2, 0x01]))) {
    throw new Error('Baileys no codificó el audio dentro del sticker (campo 26)');
  }

  const mensaje = generateWAMessageFromContent(jid, { stickerMessage }, {
    userJid: conn.user?.id,
    quoted,
    messageId: generateMessageIDV2(conn.user?.id || '')
  });

  await relayStickerSonoro(conn, jid, mensaje.message, mensaje.key.id);
  recordarStickerSonoro(mensaje.key.id, stickerMessage, audio);

  return mensaje;
}
