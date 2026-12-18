import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import axios from 'axios';
import { threadsDownload } from '../../lib/services/lux.js';
import { threadsDownload as threadsDownloadSss } from '../../lib/scraping/threads.js';
import { enviarVideoRemoto, enviarImagenRemota } from '../../lib/media/enviar-red.js';
import { sendAlbum } from '../../lib/messaging/album.js';
import { createRuntimeFiles } from '../../lib/runtime/download-file.js';

export default new ZenCommand('threads')
  .addAlias('th', 'threadspost', 'threadsvid')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link>')
  .onExecute(async (ctx) => {
    const [url] = ctx.args;
    const prefix = ZenConfig.prefix;

    if (!url) {
      await ctx.react('🧵');
      return ctx.reply(
        `🧵 *THREADS DOWNLOAD*\n\n` +
        `‣ *Uso:* ${prefix}threads <link>\n` +
        `> _Ejemplo: ${prefix}threads https://www.threads.net/..._`
      );
    }

    if (!url.includes('threads.net') && !url.includes('threads.com')) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *ENLACE INVÁLIDO*\n\n> Asegurate de que sea un enlace de Threads`);
    }

    const chatId = ctx.chat;
    await ctx.react('⏳');

    try {
      const result = await threadsDownload(url).catch(() => null);
      const media = [];

      if (result?.type === 'video') {
        const videoUrl = result.hd || result.sd;
        if (videoUrl) media.push({ type: 'video', url: videoUrl });
      } else if (result?.images?.length) {
        media.push(...result.images.map(u => ({ type: 'image', url: u })));
      }

      if (!media.length) {
        return ctx.reply(`『 ⚠️ 』 *SIN RESULTADOS*\n\n> No pude ver ese post 🙈 Fijate que sea público.`);
      }

      const idLine = result?.videoId && result.videoId !== 'unknown' ? `‣ *ID:* ${result.videoId}\n` : '';

      const files = createRuntimeFiles();
      try {
        if (media.length === 1) {
          const item = media[0];
          const file = await files.download(item.url, { prefix: 'threads', extension: item.type === 'video' ? 'mp4' : 'jpg', timeout: 120000, minBytes: 100 });
          const caption = `🧵 *THREADS ${item.type === 'video' ? 'VIDEO' : 'IMAGEN'}*\n` +
            `‣ *Tipo:* ${item.type === 'video' ? 'Video' : 'Imagen'}\n` +
            idLine;
          await ctx.sock.sendMessage(chatId, {
            [item.type]: await prepareOutboundMedia(file),
            mimetype: item.type === 'video' ? 'video/mp4' : undefined,
            caption
          }, { quoted: ctx.rawMsg });
        } else {
          await sendAlbum(ctx, media.map((item, i) => async () => {
            try {
              const file = await files.download(item.url, { prefix: 'threads', extension: item.type === 'video' ? 'mp4' : 'jpg', timeout: 120000, minBytes: 100 });
              return {
                [item.type]: await prepareOutboundMedia(file),
                mimetype: item.type === 'video' ? 'video/mp4' : undefined,
                caption: i === 0 ? `🧵 *THREADS CARRUSEL*\n‣ *Archivos:* ${media.length}\n${idLine}` : ''
              };
            } catch {}
          }));
        }
      } finally {
        await files.cleanup();
      }

      await ctx.react('✅');

    } catch (e) {
      console.error('[THREADS ERROR]', e);
      try {
        const data = await threadsDownloadSss(url);
        const videoUrl = data?.hd || data?.sd || data?.video || (Array.isArray(data?.videos) ? data.videos[0]?.url : null);
        const images = [data?.image, ...(Array.isArray(data?.images) ? data.images : [])]
          .map((item) => (typeof item === 'string' ? item : item?.url)).filter(Boolean);
        if (!videoUrl && !images.length) throw new Error('No encontré media en ese post.');
        if (videoUrl) {
          await enviarVideoRemoto(ctx, videoUrl, { caption: '🧵 *THREADS*\n‣ *Video*' });
        } else {
          for (let i = 0; i < images.length; i++) {
            await enviarImagenRemota(ctx, images[i], { caption: i === 0 ? '🧵 *THREADS*\n‣ *Imagen*' : '' });
          }
        }
        await ctx.react('✅');
        return;
      } catch (fallbackError) {
        console.error('[THREADS FALLBACK]', fallbackError);
      }
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> No pude descargar ese hilo 😣 Probá de nuevo.`);
    }
  });