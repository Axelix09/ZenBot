import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { ZenConfig } from '../../zen.config.js';
import axios from 'axios';
import { sendAlbum } from '../../lib/messaging/album.js';
import { createRuntimeFiles } from '../../lib/runtime/download-file.js';
import { instagramDownload } from '../../lib/services/lux.js';
export default new ZenCommand('igdl')
  .addAlias('ig', 'instagram', 'instagramdl', 'reel', 'reeldl')
  .setCooldown(10)
  .setCategory('Descargas')
  .requireRegistration()
  .setUsage('<link>')
  .onExecute(async (ctx) => {
    const user = await ctx.getUser();
    const [url] = ctx.args;
    const prefix = ZenConfig.prefix;

    if (!url) {
      await ctx.react('📸');
      return ctx.reply(
        `『 📸 』 *INSTAGRAM DOWNLOAD*\n\n` +
        `✦ *Uso:* ${prefix}igdl <link>\n` +
        `✦ *Costo:* 1 ${ZenConfig.currencies.kogen.emoji}\n` +
        `> _Ejemplo: ${prefix}igdl https://instagram.com/..._`
      );
    }

    if (!url.includes('instagram.com')) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *ENLACE INVÁLIDO*\n\n> Asegurate de que sea un enlace de Instagram 🤔`);
    }

    if (user.kogen < 1) {
      await ctx.react('⚠️');
      return ctx.reply(V.kogen.insufficient('descargar', 1));
    }

    const chatId = ctx.chat;
    await ctx.react('⏳');

    try {
      const result = await instagramDownload(url).catch(() => null);

      if (!result || !result.items || result.items.length === 0) {
        return ctx.reply(`『 ⚠️ 』 *SIN CONTENIDO*\n\n> No encontré media en ese enlace o es un perfil privado 🤔`);
      }

      const mediaItems = result.items.filter(i => i.type === 'video' || i.type === 'image');

      if (mediaItems.length === 0) {
        return ctx.reply(`『 ⚠️ 』 *SIN CONTENIDO COMPATIBLE*\n\n> No encontré media compatible en ese enlace 🤔`);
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
          const captionMsg = `╔━᳀『 📸 *INSTAGRAM ${tipo.toUpperCase()}* 』═᳀\n` +
            `⌬ *Tipo:* ${item.type === 'video' ? 'Video' : 'Imagen'}\n` +
            `⌬ *Calidad:* ${item.quality || 'HD'}\n╚═━═━═━═━═━═━═━═᳀`;
          await ctx.sock.sendMessage(chatId, {
            [item.type]: await prepareOutboundMedia(file),
            caption: captionMsg
          }, { quoted: ctx.rawMsg });
        } else {
          const carouselCaption = `╔━᳀『 📸 *INSTAGRAM ${tipo.toUpperCase()}* 』═᳀\n` +
            `⌬ *Archivos:* ${mediaItems.length}\n` +
            `⌬ *Videos:* ${totalVideos}  ·  *Imágenes:* ${totalImagenes}\n╚═━═━═━═━═━═━═━═᳀`;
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

      user.kogen -= 1;
      await user.save();
      await ctx.react('✅');
      return ctx.reply(V.kogen.charged(1));

    } catch (e) {
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> Instagram no me dejó descargarlo 😤 Probá de nuevo.`);
    }
  });
