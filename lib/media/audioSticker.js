import { writeFile, readFile, unlink } from 'fs/promises';
import path from 'path';
import { tmpdir } from 'os';
import { randomUUID } from 'crypto';
import { spawn } from 'child_process';
import { generateMessageIDV2, generateWAMessageFromContent, prepareWAMessageMedia, proto } from 'baileys';
import { hasFFmpeg } from './sticker.js';

export const DURACION_MAXIMA = 9.5;

const correr = (args) =>
  new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let salida = '';

    ffmpeg.stderr.on('data', (chunk) => { salida += chunk.toString(); });
    ffmpeg.on('error', () => reject(new Error('ffmpeg no está instalado')));
    ffmpeg.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg (${code}): ${salida.slice(0, 200)}`))));
  });

export const soportaStickerConAudio = () =>
  Boolean(proto?.Message?.StickerMessage?.prototype && 'audioMessage' in proto.Message.StickerMessage.prototype);

const esOgg = (buffer) => buffer.subarray(0, 4).toString('latin1') === 'OggS';

export async function audioOpusDesdeMedia(buffer, { ext = '.mp4', duracion = DURACION_MAXIMA } = {}) {
  if (!(await hasFFmpeg())) {
    if (esOgg(buffer)) return buffer;
    throw new Error('ffmpeg no está instalado');
  }

  const entrada = path.join(tmpdir(), `${randomUUID()}${ext}`);
  const salida = path.join(tmpdir(), `${randomUUID()}.ogg`);

  await writeFile(entrada, buffer);

  try {
    await correr([
      '-i', entrada,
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

    return audio;
  } finally {
    await unlink(entrada).catch(() => {});
    await unlink(salida).catch(() => {});
  }
}

export async function sendStickerWithAudio(conn, jid, { sticker, audio, quoted, contextInfo = {} }) {
  if (!soportaStickerConAudio()) {
    throw new Error('tu Baileys no tiene el campo audioMessage; corré npm install para parchearlo');
  }

  const [mediaSticker, mediaAudio] = await Promise.all([
    prepareWAMessageMedia({ sticker }, { upload: conn.waUploadToServer }),
    prepareWAMessageMedia({ audio, mimetype: 'audio/ogg; codecs=opus' }, { upload: conn.waUploadToServer })
  ]);

  const mensaje = generateWAMessageFromContent(jid, {
    stickerMessage: {
      ...mediaSticker.stickerMessage,
      audioMessage: mediaAudio.audioMessage,
      contextInfo
    }
  }, {
    userJid: conn.user?.id,
    quoted,
    messageId: generateMessageIDV2(conn.user?.id || '')
  });

  await conn.relayMessage(jid, mensaje.message, { messageId: mensaje.key.id });

  return mensaje;
}
