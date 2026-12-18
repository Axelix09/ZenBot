import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { stat } from 'node:fs/promises';
import { downloadToRuntimeFile, removeRuntimeFile } from '../../lib/runtime/download-file.js';
import { facebookDownload } from '../../lib/services/lux.js';
import { fgetDownload } from '../../lib/scraping/facebook.js';
import { enviarVideoRemoto, enviarAudioRemoto } from '../../lib/media/enviar-red.js';
import { createLocalDocument, sanitizeFilename } from '../../lib/media/local-document.js';

const DOCUMENT_LIMIT_BYTES = 50 * 1024 * 1024;
const UA = 'Mozilla/5.0 (Linux; Android 11; Redmi Note 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const LINK_REGEX = /(?:https?:\/\/)?(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.watch)\/.+/i;

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), ms);
    })
  ]).finally(() => clearTimeout(timer));
}

async function resolveFacebook(url) {
  const data = await facebookDownload(url);
  return { ...data, referer: null };
}

export default new ZenCommand('fbdl')
  .addAlias('fb', 'facebook', 'facebookdl')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link>')
  .onExecute(async (ctx) => {
    const [url] = ctx.args;
    const prefix = ZenConfig.prefix;

    if (!url) {
      await ctx.react('📘');
      return ctx.reply(
        `📘 *FACEBOOK DOWNLOAD*\n\n` +
        `‣ *Uso:* ${prefix}fbdl <link>\n` +
        `> _Ejemplo: ${prefix}fbdl https://facebook.com/..._`
      );
    }

    if (!LINK_REGEX.test(url)) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *ENLACE INVÁLIDO*\n\n> Asegúrate de que sea un enlace de Facebook 🤨`);
    }

    const chatId = ctx.chat;
    await ctx.react('⏳');

    let filePath = null;
    try {
      const data = await resolveFacebook(url);
      const bestQuality = data.downloads.find(d => d.type === 'video') || data.downloads[0];
      const isAudio = bestQuality.type === 'audio';

      filePath = await downloadToRuntimeFile(bestQuality.url, {
        prefix: 'facebook',
        extension: isAudio ? 'mp3' : 'mp4',
        timeout: 120000,
        minBytes: 1024,
        headers: data.referer ? { 'User-Agent': UA, Referer: data.referer } : { 'User-Agent': UA }
      });

      const caption = `📘 *FACEBOOK*\n` +
        `‣ *Título:* ${data.title}\n` +
        `‣ *Calidad:* ${bestQuality.quality}`;

      if (isAudio) {
        await ctx.sock.sendMessage(chatId, {
          audio: await prepareOutboundMedia(filePath),
          mimetype: 'audio/mpeg',
          ptt: false
        }, { quoted: ctx.rawMsg });
      } else {
        const { size } = await stat(filePath);
        if (size > DOCUMENT_LIMIT_BYTES) {
          const fileName = `${sanitizeFilename(data.title || 'facebook')}.mp4`;
          const content = createLocalDocument(filePath, { fileName, mimetype: 'video/mp4', caption });
          try {
            await ctx.sock.sendMessage(chatId, content, { quoted: ctx.rawMsg });
          } finally {
            content.document.stream.destroy?.();
          }
        } else {
          await ctx.sock.sendMessage(chatId, {
            video: await prepareOutboundMedia(filePath),
            mimetype: 'video/mp4',
            caption
          }, { quoted: ctx.rawMsg });
        }
      }

      await ctx.react('✅');

    } catch (e) {
      console.error('[FACEBOOK ERROR]', e);
      try {
        const data = await fgetDownload(url);
        const downloads = Array.isArray(data.downloads) ? data.downloads : [];
        const bestVideo = downloads.find((d) => d.type === 'video') || downloads[0];
        const bestAudio = downloads.find((d) => d.type === 'audio');
        if (!bestVideo && !bestAudio) throw new Error('No encontré enlaces de descarga.');
        const target = bestVideo || bestAudio;
        const caption = `📘 *FACEBOOK*\n‣ *Título:* ${data.title || 'Facebook Video'}\n‣ *Calidad:* ${target.quality || 'HD'}`;
        if (target.type === 'audio') {
          await enviarAudioRemoto(ctx, target.url, { caption, fileName: 'facebook.mp3' });
        } else {
          await enviarVideoRemoto(ctx, target.url, { caption });
        }
        await ctx.react('✅');
        return;
      } catch (fallbackError) {
        console.error('[FACEBOOK FALLBACK]', fallbackError);
      }
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> ${e.message || 'No pude bajar ese video de Facebook'}`);
    } finally {
      if (filePath) await removeRuntimeFile(filePath);
    }
  });
