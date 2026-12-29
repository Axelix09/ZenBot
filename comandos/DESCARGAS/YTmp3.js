import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import fs from 'fs';
import path from 'path';
import { rm } from 'fs/promises';
import { downloadToFile } from '../../lib/runtime/download-file.js';
import { youtubeMedia, youtubeSearch } from '../../lib/services/lux.js';
import { cnvConvert } from '../../lib/scraping/cnv.js';
import { sanitizeFilename, POWERED_BY } from '../../lib/media/local-document.js';
import { compressAudio } from '../../lib/media/audio-transcode.js';

const DL_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function streamToFile(url, outputPath, extraHeaders = {}) {
  await downloadToFile(url, outputPath, { headers: extraHeaders, timeoutMs: 300000, userAgent: DL_UA });
}

const searchMedia = youtubeSearch;
const searchAudio = youtubeSearch;

async function downloadYoutube(videoId, type, outputPath) {
  const link = `https://youtu.be/${videoId}`;
  try {
    const media = await youtubeMedia(link, { type });
    if (media?.filePath) {
      await fs.promises.copyFile(media.filePath, outputPath);
      if (media.tempDir) await rm(media.tempDir, { recursive: true, force: true }).catch(() => {});
      else await rm(media.filePath, { force: true }).catch(() => {});
      console.log(`[ytmp3] ${media.source || 'DK'} respondió con el archivo multimedia.`);
      return { title: media.title, source: media.source || 'dk-ytdl' };
    }
    if (!media?.url) throw new Error('El scraper no devolvió una URL');
    await streamToFile(media.url, outputPath, media.downloadHeaders || {});
    console.log(`[ytmp3] ${media.source || 'SSYouTube'} respondió con el enlace multimedia.`);
    return { title: media.title, source: media.source || 'ssyoutube' };
  } catch (error) {
    console.warn(`[ytmp3] Scraper principal falló; pruebo con CNV: ${error?.message || error}`);
    const media = await cnvConvert({ link, format: 'mp3' });
    if (!media?.url) throw new Error('CNV no entregó el enlace multimedia');
    await streamToFile(media.url, outputPath, media.downloadHeaders);
    return { title: media.title, source: 'cnv' };
  }
}

export default new ZenCommand('ytmp3')
  .addAlias('yta', 'ytaudio', 'ytmp3dl')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link|texto>')
  .onExecute(async (ctx) => {
    const command = ctx.commandName.toLowerCase();
    const prefix = ZenConfig.prefix;

    if (command === 'ytmp3dl') {
      let type = ctx.args[0];
      let videoId = ctx.args[1];

      if (!videoId && type) {
        videoId = type;
        type = 'norm';
      }

      if (!videoId) {
        await ctx.react('⚠️');
        return ctx.reply(`⚠️ *FORMATO INVÁLIDO*\n\n> Eso no me cierra\n> Usá: ${prefix}ytmp3dl norm <id>`);
      }

      await ctx.react('⏳');
      const isDoc = type === 'doc';
      const tmpDir = path.resolve('./tmp');

      if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

      const rawFilePath = path.join(tmpDir, `raw_${Date.now()}_${Math.random().toString(36).substring(7)}.tmp`);
      const optFilePath = path.join(tmpDir, `ytmp3_${Date.now()}_${Math.random().toString(36).substring(7)}.mp3`);

      try {
        const dl = await downloadYoutube(videoId, 'audio', rawFilePath);

        if (!fs.existsSync(rawFilePath) || fs.statSync(rawFilePath).size < 1000) {
          throw new Error('Archivo corrupto');
        }

        let finalPath = rawFilePath;
        if (dl.source !== 'hikari' && dl.source !== 'dk-ytdl') {
          const compressed = await compressAudio(rawFilePath, optFilePath);
          if (compressed && fs.existsSync(optFilePath) && fs.statSync(optFilePath).size > 1000) {
            finalPath = optFilePath;
          }
        }

        let dlTitle = dl.title || 'YouTube Audio';
        if (!dl.title) {
          try {
            const info = await searchAudio(videoId);
            dlTitle = info.title;
          } catch {}
        }

        const safeName = `${sanitizeFilename(dlTitle)}.mp3`;

        if (isDoc) {
          await ctx.sock.sendMessage(ctx.chat, {
            document: await prepareOutboundMedia(finalPath),
            mimetype: 'audio/mpeg',
            fileName: safeName,
            caption: POWERED_BY
          }, { quoted: ctx.rawMsg });
        } else {
          await ctx.sock.sendMessage(ctx.chat, {
            audio: await prepareOutboundMedia(finalPath),
            mimetype: 'audio/mpeg',
            fileName: safeName
          }, { quoted: ctx.rawMsg });
        }

        await ctx.react('✅');
      } catch {
        await ctx.react('❌');
        return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> No pude descargar el audio 😭 Probá de nuevo.`);
      } finally {
        await rm(rawFilePath, { force: true }).catch(() => {});
        await rm(optFilePath, { force: true }).catch(() => {});
      }
      return;
    }

    const query = ctx.args.join(' ').trim();
    if (!query) {
      await ctx.react('🎧');
      return ctx.reply(
        `🎧 *YOUTUBE MP3*\n\n` +
        `‣ *Uso:* ${prefix}ytmp3 <link|texto>\n` +
        `> _Ejemplo: ${prefix}ytmp3 sia snowman_`
      );
    }

    await ctx.react('🔍');
    let videoInfo;
    try {
      videoInfo = await searchAudio(query);
    } catch {
      await ctx.react('❌');
      return ctx.reply(`『 ⚠️ 』 *SIN RESULTADOS*\n\n> No encontré resultados 😞 Probá con otras palabras.`);
    }

    const buttons = [{
      type: 'single_select',
      title: 'Elegir formato',
      sections: [{
        title: 'Formatos de audio',
        rows: [
          { header: '', title: 'Audio (MP3)', description: 'Reproductor de audio estándar', id: `${prefix}ytmp3dl norm ${videoInfo.id}` },
          { header: '', title: 'Audio (Documento)', description: 'Archivo original descargable', id: `${prefix}ytmp3dl doc ${videoInfo.id}` }
        ]
      }]
    }];

    let imagen = videoInfo.thumbnail;
    if (videoInfo.thumbnail) {
      try {
        const res = await fetch(videoInfo.thumbnail);
        if (res.ok) imagen = Buffer.from(await res.arrayBuffer());
      } catch {}
    }

    await ctx.sock.sendButtons(ctx.chat, {
      text: `🎧 *YOUTUBE MP3*\n‣ *Título:* ${videoInfo.title}\n‣ *Canal:* ${videoInfo.channel}\n‣ *Duración:* ${videoInfo.duration}\n‣ Selecciona el formato para descargar:`,
      footer: ZenConfig.botName,
      image: imagen,
      preview: {
        url: `https://youtu.be/${videoInfo.id}`,
        title: videoInfo.title || 'YouTube MP3',
        body: `POWERED BY | ${ZenConfig.ownerName}`
      },
      buttons
    });
  });
