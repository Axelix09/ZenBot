import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import axios from 'axios';
import { sendAlbum } from '../../lib/messaging/album.js';
import { createRuntimeFiles } from '../../lib/runtime/download-file.js';
import { instagramDownload } from '../../lib/services/lux.js';
import { igDownload } from '../../lib/scraping/instagram.js';
import { enviarVideoRemoto, enviarImagenRemota } from '../../lib/media/enviar-red.js';
export default new ZenCommand('igdl')
  .addAlias('ig', 'instagram', 'instagramdl', 'reel', 'reeldl')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link>')
  .onExecute(async (ctx) => {
    const [url] = ctx.args;
    const prefix = ZenConfig.prefix;

    if (!url) {
      await ctx.react('📸');
      return ctx.reply(
        `📸 *INSTAGRAM DOWNLOAD*\n\n` +
        `‣ *Uso:* ${prefix}igdl <link>\n` +
        `> _Ejemplo: ${prefix}igdl https://instagram.com/..._`
      );
    }

    if (!url.includes('instagram.com')) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *ENLACE INVÁLIDO*\n\n> Asegurate de que sea un enlace de Instagram`);
    }

    const chatId = ctx.chat;
    await ctx.react('⏳');

    try {
      const result = await instagramDownload(url).catch(() => null);

      if (!result || !result.items || result.items.length === 0) {
        return ctx.reply(`⚠️ *SIN CONTENIDO*\n\n> No encontré media en ese enlace o es un perfil privado`);
      }

      const mediaItems = result.items.filter(i => i.type === 'video' || i.type === 'image');

      if (mediaItems.length === 0) {
        return ctx.reply(`⚠️ *SIN CONTENIDO COMPATIBLE*\n\n> No encontré media compatible en ese enlace`);
      }

      const tipos = { reel: 'Reel', post: 'Publicación', story: 'Historia', video: 'Video' };
      const tipo = tipos[result.type] || 'Publicación';
      const totalVideos = mediaItems.filter(i => i.type === 'video').length;
      const totalImagenes = mediaItems.length - totalVideos;

      const files = createRuntimeFiles();
      try {
        if (mediaItems.length === 1) {
          const item = mediaItems[0];
          const file = await files.download(item.url, { prefix: 'instagram', extension: item.type === 'video' ? 'mp4' : 'jpg', timeout: 120000, minBytes: 100 });
          const captionMsg = `📸 *INSTAGRAM ${tipo.toUpperCase()}*\n` +
            `‣ *Tipo:* ${item.type === 'video' ? 'Video' : 'Imagen'}\n` +
            `‣ *Calidad:* ${item.quality || 'HD'}`;
          await ctx.sock.sendMessage(chatId, {
            [item.type]: await prepareOutboundMedia(file),
            caption: captionMsg
          }, { quoted: ctx.rawMsg });
        } else {
          const carouselCaption = `📸 *INSTAGRAM ${tipo.toUpperCase()}*\n` +
            `‣ *Archivos:* ${mediaItems.length}\n` +
            `‣ *Videos:* ${totalVideos}  ·  *Imágenes:* ${totalImagenes}`;
          await sendAlbum(ctx, mediaItems.map((item, i) => async () => {
            try {
              const file = await files.download(item.url, { prefix: 'instagram', extension: item.type === 'video' ? 'mp4' : 'jpg', timeout: 120000, minBytes: 100 });
              return {
                [item.type]: await prepareOutboundMedia(file),
                caption: i === 0 ? carouselCaption : ''
              };
            } catch (err) {}
          }));
        }
      } finally {
        await files.cleanup();
      }

      await ctx.react('✅');

    } catch (e) {
      console.error('[INSTAGRAM ERROR]', e);
      try {
        const data = await igDownload(url);
        const items = (data?.items || []).filter((i) => i?.url).slice(0, 6);
        if (!items.length) throw new Error('No encontré media en ese enlace.');
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          const caption = i === 0 ? `📸 *INSTAGRAM*\n‣ *Tipo:* ${item.type === 'video' ? 'Video' : 'Imagen'}\n‣ *Calidad:* ${item.quality || 'HD'}` : '';
          if (item.type === 'video') await enviarVideoRemoto(ctx, item.url, { caption });
          else await enviarImagenRemota(ctx, item.url, { caption });
        }
        await ctx.react('✅');
        return;
      } catch (fallbackError) {
        console.error('[INSTAGRAM FALLBACK]', fallbackError);
      }
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> Instagram no me dejó descargarlo 😤 Probá de nuevo.`);
    }
  });
