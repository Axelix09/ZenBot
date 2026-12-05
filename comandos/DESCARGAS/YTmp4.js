import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { rm } from 'fs/promises';
import { pipeline } from 'stream/promises';
import { youtubeMedia, youtubeSearch } from '../../lib/services/lux.js';
import { cnvConvert } from '../../lib/scraping/cnv.js';
import { ytdlpMedia } from '../../lib/scraping/ytdlp.js';
import { sanitizeFilename } from '../../lib/media/local-document.js';

const DL_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function streamToFile(url, outputPath, extraHeaders = {}) {
  const response = await axios({
    url,
    method: 'GET',
    responseType: 'stream',
    timeout: 120000,
    signal: AbortSignal.timeout(300000),
    headers: { 'User-Agent': DL_UA }
  });
  await pipeline(response.data, fs.createWriteStream(outputPath));
}

const searchMedia = youtubeSearch;
const searchAudio = youtubeSearch;
const searchVideo = youtubeSearch;

async function downloadYoutube(videoId, type, outputPath) {
  const link = `https://youtu.be/${videoId}`;
  try {
    const media = await youtubeMedia(link, { type });
    if (!media?.url) throw new Error('LuxInfinity no entregó el enlace multimedia');
    await streamToFile(media.url, outputPath);
    console.log('[ytmp4] LuxInfinity respondió con el enlace multimedia.');
    return { title: media.title, source: 'lux' };
  } catch (error) {
    console.warn(`[ytmp4] LuxInfinity falló; pruebo con yt-dlp local: ${error?.message || error}`);
    try {
      const ytd = await ytdlpMedia(link, { type, outputPath });
      if (ytd?.filePath) return { title: ytd.title || 'YouTube Video', source: 'ytdlp' };
      if (ytd?.url) {
        await streamToFile(ytd.url, outputPath, ytd.downloadHeaders);
        return { title: ytd.title, source: 'ytdlp' };
      }
    } catch (ytdError) {
      console.warn(`[ytmp4] yt-dlp no disponible o falló; uso CNV: ${ytdError?.message || ytdError}`);
    }
    console.warn('[ytmp4] uso CNV como último respaldo');
    const media = await cnvConvert({ link, format: 'mp4' });
    if (!media?.url) throw new Error('CNV no devolvió una URL');
    await streamToFile(media.url, outputPath, media.downloadHeaders);
    return { title: media.title, source: 'cnv' };
  }
}

export default new ZenCommand('ytmp4')
  .addAlias('ytv', 'ytvideo', 'ytmp4dl')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link|texto>')
  .onExecute(async (ctx) => {
    const command = ctx.commandName.toLowerCase();
    const prefix = ZenConfig.prefix;

    if (command === 'ytmp4dl') {
      let type = ctx.args[0];
      let videoId = ctx.args[1];

      if (!videoId && type) {
        videoId = type;
        type = 'norm';
      }

      if (!videoId) {
        await ctx.react('⚠️');
        return ctx.reply(`⚠️ *FORMATO INVÁLIDO*\n\n> Eso no me cierra\n> Usá: ${prefix}ytmp4dl norm <id>`);
      }

      await ctx.react('⏳');
      const isDoc = type === 'doc';
      const tmpDir = path.resolve('./tmp');

      if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

      const localFilePath = path.join(tmpDir, `ytmp4_${Date.now()}_${Math.random().toString(36).substring(7)}.mp4`);

      try {
        const dl = await downloadYoutube(videoId, 'video', localFilePath);

        if (!fs.existsSync(localFilePath) || fs.statSync(localFilePath).size < 1000) {
          throw new Error('Archivo corrupto');
        }

        let dlTitle = dl.title || 'YouTube Video';
        if (!dl.title) {
          try {
            const info = await searchVideo(videoId);
            dlTitle = info.title;
          } catch {}
        }

        const safeName = `${sanitizeFilename(dlTitle)}.mp4`;

        if (isDoc) {
          await ctx.sock.sendMessage(ctx.chat, {
            document: await prepareOutboundMedia(localFilePath),
            mimetype: 'video/mp4',
            fileName: safeName,
            caption: `🎬 *${dlTitle}*`
          }, { quoted: ctx.rawMsg });
        } else {
          await ctx.sock.sendMessage(ctx.chat, {
            video: await prepareOutboundMedia(localFilePath),
            mimetype: 'video/mp4',
            caption: `🎬 *${dlTitle}*`
          }, { quoted: ctx.rawMsg });
        }

        await ctx.react('✅');
      } catch {
        await ctx.react('❌');
        return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> No pude descargar el video 😭 Probá de nuevo.`);
      } finally {
        await rm(localFilePath, { force: true }).catch(() => {});
      }
      return;
    }

    const query = ctx.args.join(' ').trim();
    if (!query) {
      await ctx.react('🎬');
      return ctx.reply(
        `🎬 *YOUTUBE MP4*\n\n` +
        `‣ *Uso:* ${prefix}ytmp4 <link|texto>\n` +
        `> _Ejemplo: ${prefix}ytmp4 https://youtu.be/xxx_`
      );
    }

    await ctx.react('🔍');
    let videoInfo;
    try {
      videoInfo = await searchVideo(query);
    } catch {
      await ctx.react('❌');
      return ctx.reply(`『 ⚠️ 』 *SIN RESULTADOS*\n\n> No encontré resultados 😕 Probá con otro título.`);
    }

    const buttons = [{
      type: 'single_select',
      title: 'Elegir formato',
      sections: [{
        title: 'Formatos de video',
        rows: [
          { header: '', title: 'Video (MP4)', description: 'Reproductor de video estándar', id: `${prefix}ytmp4dl norm ${videoInfo.id}` },
          { header: '', title: 'Video (Documento)', description: 'Archivo original descargable', id: `${prefix}ytmp4dl doc ${videoInfo.id}` }
        ]
      }]
    }];

    await ctx.sock.sendButtons(ctx.chat, {
      text: `🎬 *YOUTUBE MP4*\n‣ *Título:* ${videoInfo.title}\n‣ *Canal:* ${videoInfo.channel}\n‣ *Duración:* ${videoInfo.duration}\n‣ Selecciona el formato para descargar:`,
      footer: ZenConfig.botName,
      image: videoInfo.thumbnail,
      buttons
    });
  });
