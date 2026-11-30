import { writeFile, readFile, unlink } from 'fs/promises';
import path from 'path';
import { tmpdir } from 'os';
import { randomUUID } from 'crypto';
import { spawn } from 'child_process';
import { generateMessageIDV2, generateWAMessageFromContent, prepareWAMessageMedia, proto } from 'baileys';
import { hasFFmpeg, MAX_STICKER_DURATION_SECONDS } from './sticker.js';

export const DURACION_MAXIMA = MAX_STICKER_DURATION_SECONDS;
const FFMPEG_TIMEOUT_MS = 30000;

const correr = (args) =>
  new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let salida = '';
    let terminado = false;
    const timer = setTimeout(() => {
      terminado = true;
      ffmpeg.kill('SIGKILL');
      reject(new Error('ffmpeg tardó demasiado; probá con un archivo más corto'));
    }, FFMPEG_TIMEOUT_MS);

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
        : reject(new Error(`ffmpeg (${code}): ${salida.slice(0, 200)}`));
    });
  });

export const soportaStickerConAudio = () =>
  Boolean(proto?.Message?.StickerMessage?.prototype && 'audioMessage' in proto.Message.StickerMessage.prototype);

const esOgg = (buffer) => buffer.subarray(0, 4).toString('latin1') === 'OggS';

export const esWebpAnimado = (buffer) =>
  Buffer.isBuffer(buffer)
  && buffer.length > 30
  && buffer.subarray(0, 4).toString('latin1') === 'RIFF'
  && buffer.indexOf('ANMF') !== -1;

const duracionDeStderr = (salida) => {
  const m = /Duration:\s*(\d+):(\d+):(\d+)\.(\d+)/.exec(salida || '');
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(`0.${m[4]}`);
};

export async function audioOpusDesdeMedia(buffer, { ext = '.mp4', duracion = DURACION_MAXIMA } = {}) {
  if (!(await hasFFmpeg())) {
    if (esOgg(buffer)) return { audio: buffer, duracion: null };
    throw new Error('ffmpeg no está instalado');
  }

  const entrada = path.join(tmpdir(), `${randomUUID()}${ext}`);
  const salida = path.join(tmpdir(), `${randomUUID()}.ogg`);

  await writeFile(entrada, buffer);

  try {
    const salidaStderr = await correr([
      '-i', entrada,
      '-map', '0:a:0?',
      '-t', String(duracion),
      '-vn',
      '-ac', '1',
      '-ar', '48000',
      '-c:a', 'libopus',
      '-b:a', '48k',
      '-application', 'audio',
      '-f', 'ogg',
      '-y', salida
    ]);

    const audio = await readFile(salida);
    if (!audio.length) throw new Error('el audio quedó vacío');

    const duracionReal = Math.min(duracionDeStderr(salidaStderr) ?? duracion, duracion);
    return { audio, duracion: duracionReal > 0 ? Math.round(duracionReal) : null };
  } finally {
    await unlink(entrada).catch(() => {});
    await unlink(salida).catch(() => {});
  }
}

export async function sendStickerWithAudio(conn, jid, { sticker, audio, animated = false, seconds, quoted, contextInfo = {} }) {
  if (!soportaStickerConAudio()) {
    throw new Error('tu Baileys no tiene el campo audioMessage; corré npm install para parchearlo');
  }

  const [mediaSticker, mediaAudio] = await Promise.all([
    prepareWAMessageMedia({ sticker, isAnimated: animated }, { upload: conn.waUploadToServer }),
    prepareWAMessageMedia({ audio, mimetype: 'audio/ogg; codecs=opus' }, { upload: conn.waUploadToServer })
  ]);

  const segundos = Math.min(
    Math.max(Math.round(seconds || mediaAudio.audioMessage?.seconds || DURACION_MAXIMA), 1),
    DURACION_MAXIMA
  );

  const audioMessage = proto.Message.AudioMessage.create({
    ...mediaAudio.audioMessage,
    mimetype: 'audio/ogg; codecs=opus',
    ptt: true,
    seconds: segundos
  });

  const stickerMessage = {
    ...mediaSticker.stickerMessage,
    isAnimated: animated,
    audioMessage,
    contextInfo
  };

  const stickerBytes = proto.Message.StickerMessage.encode(stickerMessage).finish();
  if (!Buffer.from(stickerBytes).includes(Buffer.from([0xd2, 0x01]))) {
    throw new Error('Baileys no codificó el audio dentro del sticker (campo protobuf 26)');
  }

  const mensaje = generateWAMessageFromContent(jid, {
    stickerMessage
  }, {
    userJid: conn.user?.id,
    quoted,
    messageId: generateMessageIDV2(conn.user?.id || '')
  });

  await conn.relayMessage(jid, mensaje.message, { messageId: mensaje.key.id });

  return mensaje;
}
