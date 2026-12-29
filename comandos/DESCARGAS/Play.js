import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import fs from 'node:fs';
import path from 'node:path';
import { rm } from 'node:fs/promises';
import { downloadToFile } from '../../lib/runtime/download-file.js';
import { youtubeMedia, youtubeSearch } from '../../lib/services/lux.js';
import { cnvConvert } from '../../lib/scraping/cnv.js';
import { createLocalDocument, sanitizeFilename } from '../../lib/media/local-document.js';
import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { compressAudio } from '../../lib/media/audio-transcode.js';
import { compressVideo } from '../../lib/media/video-compress.js';

const DL_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MIN_MEDIA_BYTES = 1000;
const AUDIO_EXTENSIONS = new Set(['aac', 'flac', 'm4a', 'mp3', 'oga', 'ogg', 'opus', 'wav', 'webm']);
const AUDIO_MIME_TYPES = {
  aac: 'audio/aac',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  oga: 'audio/ogg',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  wav: 'audio/wav',
  webm: 'audio/webm'
};
const VIDEO_EXTENSIONS = new Set(['3gp', 'mkv', 'mov', 'mp4', 'webm']);
const VIDEO_MAX_BYTES = 25 * 1024 * 1024;
const VIDEO_TARGET_BYTES = 24 * 1024 * 1024;
const VIDEO_DOCUMENT_LIMIT_BYTES = 50 * 1024 * 1024;
const VIDEO_MAX_DURATION_SECONDS = 60 * 60;

const parseDuration = (value) => {
  const text = String(value || '').trim();
  const m = /^(\d+):([0-5]?\d)(?::([0-5]?\d))?$/.exec(text);
  if (!m) return null;
  return m[3]
    ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
    : Number(m[1]) * 60 + Number(m[2]);
};
const VIDEO_MIME_TYPES = {
  '3gp': 'video/3gpp',
  mkv: 'video/x-matroska',
  mov: 'video/quicktime',
  mp4: 'video/mp4',
  webm: 'video/webm'
};

function normalizeExtension(value, fallback) {
  const extension = String(value || '').toLowerCase().replace(/^\./, '').replace(/[^a-z0-9]/g, '');
  return AUDIO_EXTENSIONS.has(extension) ? extension : fallback;
}

function normalizeVideoExtension(value) {
  const extension = String(value || '').toLowerCase().replace(/^\./, '').replace(/[^a-z0-9]/g, '');
  return VIDEO_EXTENSIONS.has(extension) ? extension : 'mp4';
}

async function snifearExtensionDeAudio(filePath) {
  const fd = await fs.promises.open(filePath, 'r');
  try {
    const { buffer } = await fd.read(Buffer.alloc(12), 0, 12, 0);
    if (buffer.subarray(0, 4).toString('hex') === '1a45dfa3') return 'webm';
    if (buffer.subarray(4, 8).toString('latin1') === 'ftyp') return 'm4a';
    if (buffer.subarray(0, 4).toString('latin1') === 'OggS') return 'ogg';
    if (buffer.subarray(0, 3).toString('latin1') === 'ID3' || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)) return 'mp3';
    return null;
  } finally {
    await fd.close();
  }
}

async function streamToFile(url, outputPath, extraHeaders = {}) {
  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error('LuxInfinity devolvió una URL de descarga inválida');
  }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new Error('El enlace de descarga no usa HTTP/HTTPS');
  }

  const { size, contentType } = await downloadToFile(parsedUrl.href, outputPath, {
    headers: extraHeaders,
    timeoutMs: 300000,
    userAgent: DL_UA
  });
  if (contentType.includes('text/html')) {
    await rm(outputPath, { force: true }).catch(() => {});
    throw new Error('El servidor devolvió una página HTML en vez del archivo multimedia');
  }

  if (size < MIN_MEDIA_BYTES) throw new Error(`La descarga quedó incompleta (${size} bytes)`);
  return { size, contentType };
}

async function resolvePlayMedia(videoId, requestedType) {
  const link = `https://youtu.be/${videoId}`;
  const format = requestedType === 'audio' ? 'mp3' : 'mp4';

  try {
    const media = await youtubeMedia(link, { type: requestedType });
    if (!media?.url && !media?.filePath) throw new Error('El scraper no devolvió un enlace ni un archivo');
    console.log(`[playdl] ${media.source || 'DK'} respondió con el multimedia.`);
    return {
      ...media,
      extension: media.extension || format,
      source: media.source || 'dk-ytdl'
    };
  } catch (error) {
    console.warn(`[playdl] Scraper principal falló; pruebo con CNV: ${error?.message || error}`);
  }

  const cnv = await cnvConvert({ link, format });
  if (!cnv?.url) throw new Error('CNV no entregó el enlace multimedia');
  return {
    ...cnv,
    extension: cnv.extension || format,
    source: 'cnv'
  };
}

const searchMedia = youtubeSearch;

export default new ZenCommand('play')
  .addAlias('playvid', 'play2')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<texto|link>')
  .onExecute(async (ctx) => {
    const query = ctx.args.join(' ').trim();
    const prefix = ZenConfig.prefix;

    if (!query) {
      await ctx.react('▶️');
      return ctx.reply(
        `▶️ *YOUTUBE PLAY*\n\n` +
        `‣ *Uso:* ${prefix}${ctx.commandName} <texto|link>\n` +
        `> _Ejemplo: ${prefix}${ctx.commandName} sia snowman_`
      );
    }

    await ctx.react('🔍');
    let videoInfo;
    try {
      videoInfo = await searchMedia(query);
    } catch (error) {
      console.error('[play] Falló la búsqueda de YouTube:', error?.message || error);
      await ctx.react('❌');
      return ctx.reply(`『 ⚠️ 』 *SIN RESULTADOS*\n\n> No encontré nada en YouTube 😢 Probá con otro título.`);
    }

    const videoId = videoInfo.id;
    const buttons = [
      { type: 'quick_reply', text: '🎵 Audio', id: `${prefix}playdl audio ${videoId}` },
      { type: 'quick_reply', text: '🎬 Video', id: `${prefix}playdl video ${videoId}` }
    ];

    let imagen = videoInfo.thumbnail;
    if (videoInfo.thumbnail) {
      try {
        const res = await fetch(videoInfo.thumbnail);
        if (res.ok) imagen = Buffer.from(await res.arrayBuffer());
      } catch {}
    }

    await ctx.sock.sendButtons(ctx.chat, {
      text: `▶️ *YOUTUBE PLAY*\n‣ *Título:* ${videoInfo.title}\n‣ *Duración:* ${videoInfo.duration}\n‣ Elegí el formato:`,
      footer: ZenConfig.botName,
      image: imagen,
      preview: {
        url: `https://youtu.be/${videoId}`,
        title: videoInfo.title || 'YouTube Play',
        body: `POWERED BY | ${ZenConfig.ownerName}`
      },
      buttons
    });
  });

export const playDlHandler = new ZenCommand('playdl')
  .setHidden(true)
  .setCooldown(2)
  .setCategory('Descargas')
  .onExecute(async (ctx) => {
    const type = String(ctx.args[0] || '').toLowerCase();
    const videoId = ctx.args[1];

    if (!videoId || !['audio', 'video', 'mp3', 'mp4'].includes(type)) {
      await ctx.react('⚠️');
      return ctx.reply(`⚠️ *FORMATO INVÁLIDO*\n\n> Usá: ${ZenConfig.prefix}playdl audio <id> o ${ZenConfig.prefix}playdl video <id>`);
    }

    const isAudio = type === 'audio' || type === 'mp3';
    const requestedType = isAudio ? 'audio' : 'video';

    let duracionSegundos = null;
    if (!isAudio) {
      try {
        duracionSegundos = parseDuration((await searchMedia(videoId)).duration);
      } catch {}
      if (duracionSegundos && duracionSegundos > VIDEO_MAX_DURATION_SECONDS) {
        await ctx.react('⚠️');
        return ctx.reply(
          `〖 ⚠️ 〗 *VIDEO MUY LARGO*\n\n` +
          `> El video dura más de 1 hora y no es práctico enviarlo por aquí\n` +
          `> Probá con uno más corto. Para audios no hay límite 🎧`
        );
      }
    }
    const tmpDir = path.resolve('./tmp');
    await fs.promises.mkdir(tmpDir, { recursive: true });

    const token = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    let rawFilePath = null;
    let optFilePath = null;
    let tempDir = null;
    let stage = 'descarga';
    let sent = false;

    try {
      await ctx.react('⏳');
      const dl = await resolvePlayMedia(videoId, requestedType);
      if (!dl?.url && !dl?.filePath) throw new Error('El servicio no entregó el enlace multimedia');
      tempDir = dl.tempDir || null;

      const rawExtension = dl.filePath ? (dl.extension || (isAudio ? 'mp3' : 'mp4')) : (isAudio ? normalizeExtension(dl.extension, 'm4a') : normalizeVideoExtension(dl.extension));
      rawFilePath = dl.filePath || path.join(tmpDir, `play_raw_${token}.${rawExtension}`);
      const downloaded = dl.filePath
        ? { size: (await fs.promises.stat(rawFilePath)).size, contentType: '' }
        : await streamToFile(dl.url, rawFilePath, dl.downloadHeaders);

      let finalPath = rawFilePath;
      let extension = rawExtension;
      if (isAudio) {
        const extensionReal = await snifearExtensionDeAudio(rawFilePath).catch(() => null);
        if (extensionReal) extension = extensionReal;
        optFilePath = path.join(tmpDir, `play_${token}.mp3`);
        if (await compressAudio(rawFilePath, optFilePath)) {
          finalPath = optFilePath;
          extension = 'mp3';
        } else {
          console.warn('[playdl] Envío el audio original de tmp porque no se pudo convertir a MP3.');
        }
      } else if ((downloaded.size || 0) > VIDEO_MAX_BYTES) {
        optFilePath = path.join(tmpDir, `play_${token}.mp4`);
        const maxHeight = duracionSegundos && duracionSegundos > 480 ? 360 : 480;
        const videoKbps = duracionSegundos
          ? Math.max(Math.min((VIDEO_TARGET_BYTES * 8) / 1000 / duracionSegundos - 96, 2500), 120)
          : null;
        if (await compressVideo(rawFilePath, optFilePath, { maxHeight, videoKbps })) {
          const optimizado = (await fs.promises.stat(optFilePath)).size;
          console.log(`[playdl] Video optimizado: ${(downloaded.size / 1048576).toFixed(1)}MB -> ${(optimizado / 1048576).toFixed(1)}MB`);
          finalPath = optFilePath;
          extension = 'mp4';
        } else {
          console.warn('[playdl] Video grande: envío el original porque no se pudo comprimir.');
        }
      }

      let title = dl.title || 'YouTube Media';
      if (!dl.title) {
        try {
          title = (await searchMedia(videoId)).title || title;
        } catch {}
      }
      const mime = isAudio
        ? (AUDIO_MIME_TYPES[extension] || downloaded.contentType || 'application/octet-stream')
        : (VIDEO_MIME_TYPES[extension] || downloaded.contentType || 'video/mp4');
      const fileName = `${sanitizeFilename(title)}.${extension}`;
      const caption = isAudio ? `🎧 *${title}*` : `🎬 *${title}*`;
      const finalSize = (await fs.promises.stat(finalPath)).size;
      const sendAsDocument = isAudio || finalSize > VIDEO_DOCUMENT_LIMIT_BYTES;

      stage = 'envío a WhatsApp';
      if (sendAsDocument) {
        const content = createLocalDocument(finalPath, { fileName, mimetype: mime, caption });
        const fileStream = content.document.stream;
        try {
          await ctx.sock.sendMessage(ctx.chat, content, { quoted: ctx.rawMsg });
          sent = true;
        } finally {
          if (!fileStream.destroyed) fileStream.destroy();
        }
      } else {
        await ctx.sock.sendMessage(ctx.chat, {
          video: await prepareOutboundMedia(finalPath),
          mimetype: mime,
          caption
        }, { quoted: ctx.rawMsg });
        sent = true;
      }

      await ctx.react('✅');
    } catch (error) {
      console.error(`[playdl] Falló la etapa ${stage}:`, error?.stack || error);
      await ctx.react(sent ? '⚠️' : '❌');
      if (stage === 'envío a WhatsApp') {
        return ctx.reply(`『 ❌ 』 *ERROR AL ENVIAR*\n\n> Descargué el archivo, pero WhatsApp no pudo recibirlo. Revisá la conexión y probá otra vez.`);
      }
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> No pude preparar el archivo para enviarlo. Probá de nuevo en un rato.`);
    } finally {
      if (rawFilePath) await rm(rawFilePath, { force: true }).catch(() => {});
      if (optFilePath) await rm(optFilePath, { force: true }).catch(() => {});
      if (tempDir) await rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
  });
