import { stat } from 'node:fs/promises';
import { createRuntimeFiles } from '../runtime/download-file.js';
import { prepareOutboundMedia } from './outbound-media.js';
import { createLocalDocument, sanitizeFilename } from './local-document.js';

export const DOCUMENT_LIMIT_BYTES = 50 * 1024 * 1024;

async function conArchivo(ctx, url, options, handler) {
  const files = createRuntimeFiles();
  try {
    const file = await files.download(url, options);
    return await handler(file);
  } finally {
    await files.cleanup();
  }
}

export async function enviarVideoRemoto(ctx, url, { caption = '', fileName, headers, timeout = 180000 } = {}) {
  if (!url) throw new Error('No hay enlace de video');
  return conArchivo(ctx, url, { prefix: 'video', extension: 'mp4', timeout, minBytes: 512, headers }, async (file) => {
    const { size } = await stat(file);
    if (size > DOCUMENT_LIMIT_BYTES) {
      const base = String(fileName || caption || 'video').replace(/[*_~`>#]/g, '').split('\n')[0].trim();
      const nombre = /\.[a-z0-9]{2,5}$/i.test(base) ? sanitizeFilename(base) : `${sanitizeFilename(base || 'video')}.mp4`;
      const content = createLocalDocument(file, { fileName: nombre, mimetype: 'video/mp4', caption });
      try {
        return await ctx.sock.sendMessage(ctx.chat, content, { quoted: ctx.rawMsg });
      } finally {
        content.document.stream.destroy?.();
      }
    }
    return ctx.sock.sendMessage(ctx.chat, {
      video: await prepareOutboundMedia(file),
      mimetype: 'video/mp4',
      caption
    }, { quoted: ctx.rawMsg });
  });
}

export async function enviarAudioRemoto(ctx, url, { caption = '', fileName, headers, timeout = 180000 } = {}) {
  if (!url) throw new Error('No hay enlace de audio');
  const ext = fileName?.split('.').pop()?.toLowerCase() || 'mp3';
  return conArchivo(ctx, url, { prefix: 'audio', extension: ext, timeout, minBytes: 512, headers }, async (file) => {
    return ctx.sock.sendMessage(ctx.chat, {
      audio: await prepareOutboundMedia(file),
      mimetype: ext === 'm4a' ? 'audio/mp4' : 'audio/mpeg',
      fileName: fileName || `audio.${ext}`,
      ptt: false,
      ...(caption ? { caption } : {})
    }, { quoted: ctx.rawMsg });
  });
}

export async function enviarAudioDocumentoRemoto(ctx, url, { caption = '', fileName, headers, timeout = 180000 } = {}) {
  if (!url) throw new Error('No hay enlace de audio');
  const ext = fileName?.split('.').pop()?.toLowerCase() || 'mp3';
  return conArchivo(ctx, url, { prefix: 'audio', extension: ext, timeout, minBytes: 512, headers }, async (file) => {
    const content = createLocalDocument(file, {
      fileName: fileName || `audio.${ext}`,
      mimetype: ext === 'm4a' ? 'audio/mp4' : 'audio/mpeg',
      caption
    });
    return ctx.sock.sendMessage(ctx.chat, content, { quoted: ctx.rawMsg });
  });
}

export async function enviarImagenRemota(ctx, url, { caption = '', headers, timeout = 60000 } = {}) {
  if (!url) throw new Error('No hay enlace de imagen');
  return conArchivo(ctx, url, { prefix: 'image', extension: 'jpg', timeout, minBytes: 64, headers }, async (file) => {
    return ctx.sock.sendMessage(ctx.chat, {
      image: await prepareOutboundMedia(file),
      caption
    }, { quoted: ctx.rawMsg });
  });
}
