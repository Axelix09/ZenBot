import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import axios from 'axios';
import { sendAlbum } from '../../lib/messaging/album.js';
import { createRuntimeFiles } from '../../lib/runtime/download-file.js';
import { createLocalDocument, sanitizeFilename } from '../../lib/media/local-document.js';
import { stat } from 'node:fs/promises';
import { tiktokDownload } from '../../lib/services/lux.js';

const DOCUMENT_LIMIT_BYTES = 50 * 1024 * 1024;

export default new ZenCommand('ttkdl')
  .addAlias('tiktok', 'tiktokdl', 'ttk')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link>')
  .onExecute(async (ctx) => {
    const [url] = ctx.args;
    const prefix = ZenConfig.prefix;

    if (!url) {
      await ctx.react('🎵');
      return ctx.reply(
        `🎵 *TIKTOK DOWNLOAD*\n\n` +
        `‣ *Uso:* ${prefix}ttkdl <link>\n` +
        `> _Ejemplo: ${prefix}ttkdl https://tiktok.com/..._`
      );
    }

    if (!/tiktok\.com|vt\.tiktok\.com/i.test(url)) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *ENLACE INVÁLIDO*\n\n> Asegurate de que sea un enlace de TikTok`);
    }

    const chatId = ctx.chat;
    await ctx.react('⏳');

    try {
      const data = await tiktokDownload(url).catch(() => null);

      if (!data) return ctx.reply(`『 ⚠️ 』 *ERROR DE SERVIDOR*\n\n> No pude obtener respuesta del servidor`);

      const title = data.title || 'TikTok Media';

      const files = createRuntimeFiles();
      try {
        if (data.images.length > 0) {
          const caption = `🎵 *TIKTOK — ${data.images.length} IMÁGENES*\n‣ 📝 ${title}`;

          await sendAlbum(ctx, data.images.map((imgUrl, i) => async () => {
            try {
              const imgFile = await files.download(imgUrl, { prefix: 'tiktok-image', extension: 'jpg', timeout: 60000, minBytes: 100 });
              return {
                image: await prepareOutboundMedia(imgFile),
                caption: i === 0 ? caption : ''
              };
            } catch (err) {}
          }));

          if (data.music) {
            const mp3File = await files.download(data.music, { prefix: 'tiktok-audio', extension: 'mp3', timeout: 60000, minBytes: 100 });
            await ctx.sock.sendMessage(chatId, {
              audio: await prepareOutboundMedia(mp3File),
              mimetype: 'audio/mpeg',
              ptt: false
            }, { quoted: ctx.rawMsg });
          }
        } else {
          const videoUrl = data.videoUrl;
          if (!videoUrl) return ctx.reply(`⚠️ *SIN VIDEO*\n\n> No encontré video en ese enlace 🫤`);

          const captionVid = `🎵 *TIKTOK*\n‣ 📝 ${title}`;
          const videoFile = await files.download(videoUrl, { prefix: 'tiktok-video', extension: 'mp4', timeout: 120000, minBytes: 1000 });
          const { size } = await stat(videoFile);

          if (size > DOCUMENT_LIMIT_BYTES) {
            const fileName = `${sanitizeFilename(title || 'tiktok')}.mp4`;
            const content = createLocalDocument(videoFile, { fileName, mimetype: 'video/mp4', caption: captionVid });
            try {
              await ctx.sock.sendMessage(chatId, content, { quoted: ctx.rawMsg });
            } finally {
              content.document.stream.destroy?.();
            }
          } else {
            await ctx.sock.sendMessage(chatId, {
              video: await prepareOutboundMedia(videoFile),
              mimetype: 'video/mp4',
              caption: captionVid
            }, { quoted: ctx.rawMsg });
          }
        }
      } finally {
        await files.cleanup();
      }

      await ctx.react('✅');

    } catch (e) {
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> No pude bajar ese TikTok 😭 Probá de nuevo.`);
    }
  });
