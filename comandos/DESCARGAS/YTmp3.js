import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { ZenConfig } from '../../zen.config.js';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { rm } from 'fs/promises';
import { pipeline } from 'stream/promises';
import { youtubeMedia, youtubeSearch } from '../../lib/services/lux.js';
import { cnvConvert } from '../../lib/scraping/cnv.js';
import { sanitizeFilename } from '../../lib/media/local-document.js';
import { compressAudio } from '../../lib/media/audio-transcode.js';

const DL_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function streamToFile(url, outputPath, extraHeaders = {}) {
  const response = await axios({
    url,
    method: 'GET',
    responseType: 'stream',
    timeout: 120000,
    headers: { 'User-Agent': DL_UA }
  });
  await pipeline(response.data, fs.createWriteStream(outputPath));
}

const searchMedia = youtubeSearch;
const searchAudio = youtubeSearch;

async function downloadYoutube(videoId, type, outputPath) {
  const link = `https://youtu.be/${videoId}`;
  try {
    const media = await youtubeMedia(link, { type });
    if (!media?.url) throw new Error('LuxInfinity no entregó el enlace multimedia');
    await streamToFile(media.url, outputPath);
    console.log('[ytmp3] LuxInfinity respondió con el enlace multimedia.');
    return { title: media.title, source: 'lux' };
  } catch (error) {
    console.warn(`[ytmp3] LuxInfinity falló; uso CNV como respaldo: ${error?.message || error}`);
    const media = await cnvConvert({ link, format: type === 'audio' ? 'mp3' : 'mp4' });
    if (!media?.url) throw new Error('CNV no devolvió una URL');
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
    const user = await ctx.getUser();
    const command = ctx.commandName.toLowerCase();
    const prefix = ZenConfig.prefix;

    if (command === 'ytmp3dl') {
      if ((user.kogen || 0) < 1) {
        await ctx.react('⚠️');
        return ctx.reply(V.kogen.insufficient('descargar', 1));
      }

      let type = ctx.args[0];
      let videoId = ctx.args[1];

      if (!videoId && type) {
        videoId = type;
        type = 'norm';
      }

      if (!videoId) {
        await ctx.react('⚠️');
        return ctx.reply(`『 ⚠️ 』 *FORMATO INVÁLIDO*\n\n> Eso no me cierra 😵‍💫\n> Usá: ${prefix}ytmp3dl norm <id>`);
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
        if (dl.source !== 'hikari') {
          const compressed = await compressAudio(rawFilePath, optFilePath);
          if (compressed && fs.existsSync(optFilePath) && fs.statSync(optFilePath).size > 1000) {
            finalPath = optFilePath;
          } else if (dl.source === 'senna') {
            throw new Error('Conversión fallida');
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
            caption: `🎧 *${dlTitle}*`
          }, { quoted: ctx.rawMsg });
        } else {
          await ctx.sock.sendMessage(ctx.chat, {
            audio: await prepareOutboundMedia(finalPath),
            mimetype: 'audio/mpeg',
            fileName: safeName
          }, { quoted: ctx.rawMsg });
        }

        user.kogen = Math.max(0, (user.kogen || 0) - 1);
        await user.save();
        await ctx.react('✅');
        await ctx.reply(V.kogen.used());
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
        `『 🎧 』 *YOUTUBE MP3*\n\n` +
        `✦ *Uso:* ${prefix}ytmp3 <link|texto>\n` +
        `✦ *Costo:* 1 ${ZenConfig.currencies.kogen.emoji}\n` +
        `> _Ejemplo: ${prefix}ytmp3 sia snowman_`
      );
    }

    if ((user.kogen || 0) < 1) {
      await ctx.react('⚠️');
      return ctx.reply(V.kogen.insufficient('buscar', 1));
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

    await ctx.sock.sendButtons(ctx.chat, {
      text: `╔━᳀『 🎧 *YOUTUBE MP3* 』═᳀\n⌬ *Título:* ${videoInfo.title}\n⌬ *Canal:* ${videoInfo.channel}\n⌬ *Duración:* ${videoInfo.duration}\n⌬ Selecciona el formato para descargar:\n╚═━═━═━═━═━═━═━═᳀`,
      footer: ZenConfig.botName,
      image: videoInfo.thumbnail,
      buttons
    });
  });
