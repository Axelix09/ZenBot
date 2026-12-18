import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import axios from 'axios';
import { twitterDownload } from '../../lib/services/lux.js';
import { twtDownload } from '../../lib/scraping/twitter.js';
import { enviarVideoRemoto, enviarImagenRemota } from '../../lib/media/enviar-red.js';

import { sendAlbum } from '../../lib/messaging/album.js';
import { createRuntimeFiles } from '../../lib/runtime/download-file.js';
export default new ZenCommand('twitter')
  .addAlias('tw', 'tweet', 'x')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link>')
  .onExecute(async (ctx) => {
    const [url] = ctx.args;
    const prefix = ZenConfig.prefix;

    if (!url) {
      await ctx.react('🐦');
      return ctx.reply(
        `🐦 *TWITTER/X DOWNLOAD*\n\n` +
        `‣ *Uso:* ${prefix}twitter <link>\n` +
        `> _Ejemplo: ${prefix}twitter https://x.com/..._`
      );
    }

    if (!url.includes('twitter.com') && !url.includes('x.com')) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *ENLACE INVÁLIDO*\n\n> Asegurate de que sea un enlace de X (Twitter) 🤨`);
    }

    const chatId = ctx.chat;
    await ctx.react('⏳');

    try {
      const res = await twitterDownload(url).catch(() => null);

      if (!res) {
        return ctx.reply(`『 ⚠️ 』 *SIN RESULTADOS*\n\n> No encontré nada para bajar 🤔 Revisá que el tuit tenga multimedia.`);
      }

      const media = [];

      if (res.type === 'video') {
        const videoUrl = res.hd || res.sd;
        if (videoUrl) media.push({ type: 'video', url: videoUrl });
      }
      if (res.images?.length) media.push(...res.images.map(u => ({ type: 'image', url: u })));

      if (!media.length) return ctx.reply(`『 ⚠️ 』 *SIN RESULTADOS*\n\n> No encontré nada para bajar 🤔 Revisá que el tuit tenga multimedia.`);

      const idLine = res.videoId ? `‣ *ID:* ${res.videoId}\n` : '';
      const calidad = res.sd && res.hd === res.sd ? 'SD' : 'HD';

      const files = createRuntimeFiles();
      try {
        if (media.length === 1) {
          const item = media[0];
          const captionMsg = `🐦 *TWEET DESCARGADO*\n` +
            `‣ *Tipo:* ${item.type === 'video' ? 'Video' : 'Imagen'}\n` +
            (item.type === 'video' ? `‣ *Calidad:* ${calidad}\n` : '') +
            idLine;
          const file = await files.download(item.url, { prefix: 'twitter', extension: item.type === 'video' ? 'mp4' : 'jpg', timeout: 120000, minBytes: 100 });
          await ctx.sock.sendMessage(chatId, {
            [item.type]: await prepareOutboundMedia(file),
            mimetype: item.type === 'video' ? 'video/mp4' : undefined,
            caption: captionMsg
          }, { quoted: ctx.rawMsg });
        } else {
          const carouselCaption = `🐦 *TWEET CARRUSEL*\n` +
            `‣ *Archivos:* ${media.length}\n` +
            idLine;
          await sendAlbum(ctx, media.map((item, i) => async () => {
            try {
              const file = await files.download(item.url, { prefix: 'twitter', extension: item.type === 'video' ? 'mp4' : 'jpg', timeout: 120000, minBytes: 100 });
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

      if (res.audio && res.videoId && media.some(m => m.type === 'video')) {
        await ctx.sock.sendButtons(chatId, {
          text: `🎵 *AUDIO DISPONIBLE*\n‣ ¿Quieres el audio de este tweet?`,
          footer: ZenConfig.botName,
          buttons: [
            {
              type: 'quick_reply',
              text: '🎵 Enviar audio',
              id: `${prefix}twitteraudio ${res.videoId}`
            }
          ]
        }).catch(() => {});
      }
      return;

    } catch (e) {
      console.error('[TWITTER ERROR]', e);
      try {
        const data = await twtDownload(url);
        const videos = Array.isArray(data?.videos) ? data.videos : [];
        const videoUrl = data?.hd || data?.HD || videos[0]?.url || data?.sd || data?.SD || videos[videos.length - 1]?.url;
        const images = Array.isArray(data?.images)
          ? data.images.map((item) => (typeof item === 'string' ? item : item?.url)).filter(Boolean)
          : [];
        if (!videoUrl && !images.length) throw new Error('Ese tuit no tiene multimedia.');
        if (videoUrl) {
          await enviarVideoRemoto(ctx, videoUrl, { caption: `🐦 *TWITTER/X*\n‣ *Video*` });
        } else {
          for (let i = 0; i < images.length; i++) {
            await enviarImagenRemota(ctx, images[i], { caption: i === 0 ? '🐦 *TWITTER/X*\n‣ *Imagen*' : '' });
          }
        }
        await ctx.react('✅');
        return;
      } catch (fallbackError) {
        console.error('[TWITTER FALLBACK]', fallbackError);
      }
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> No pude descargar ese tuit 😵 Probá de nuevo.`);
    }
  });

export const twitterAudioHandler = new ZenCommand('twitteraudio')
  .setHidden(true)
  .setCooldown(3)
  .setCategory('Descargas')
  .onExecute(async (ctx) => {
    const tweetId = ctx.args[0];

    if (!tweetId || !/^\d{10,}$/.test(tweetId)) {
      await ctx.react('⚠️');
      return ctx.reply(`⚠️ *FORMATO INVÁLIDO*\n\n> Creo que te faltó algo\n> Usá: ${ZenConfig.prefix}twitteraudio <id>`);
    }

    await ctx.react('⏳');

    try {
      const res = await twitterDownload(`https://x.com/i/status/${tweetId}`).catch(() => null);

      if (!res || !res.audio) {
        await ctx.react('⚠️');
        return ctx.reply(`『 ⚠️ 』 *SIN RESULTADOS*\n\n> Ese tuit no tiene audio`);
      }

      const files = createRuntimeFiles();
      try {
        const audioFile = await files.download(res.audio, { prefix: 'twitter-audio', extension: 'mp3', timeout: 120000, minBytes: 100 });
        await ctx.sock.sendMessage(ctx.chat, {
          audio: await prepareOutboundMedia(audioFile),
          mimetype: 'audio/mpeg'
        }, { quoted: ctx.rawMsg });
      } finally {
        await files.cleanup();
      }

      return ctx.react('✅');

    } catch (e) {
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> No pude enviarte el audio 😢 Probá de nuevo.`);
    }
  });
