import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { ZenConfig } from '../../zen.config.js';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { rm } from 'fs/promises';
import { spawn } from 'child_process';
import { pipeline } from 'stream/promises';
import { youtubeMedia, youtubeSearch } from '../../lib/services/lux.js';

async function streamToFile(url, outputPath) {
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
  const media = await youtubeMedia(`https://youtu.be/${videoId}`, { type });
  await streamToFile(media.url, outputPath);
  return { title: media.title, source: 'lux' };
}

export default new ZenCommand('play')
  .addAlias('playvid', 'play2')
  .setCooldown(10)
  .setCategory('Descargas')
  .requireRegistration()
  .setUsage('<texto|link>')
  .onExecute(async (ctx) => {
    const user = await ctx.getUser();
    const query = ctx.args.join(' ').trim();
    const prefix = ZenConfig.prefix;

    if (!query) {
      await ctx.react('▶️');
      return ctx.reply(
        `『 ▶️ 』 *YOUTUBE PLAY*\n\n` +
        `✦ *Uso:* ${prefix}${ctx.commandName} <texto|link>\n` +
        `✦ *Costo:* 1 ${ZenConfig.currencies.kogen.emoji}\n` +
        `> _Ejemplo: ${prefix}${ctx.commandName} sia snowman_`
      );
    }

    if ((user.kogen || 0) < 1) {
      await ctx.react('⚠️');
      return ctx.reply(V.kogen.insufficient('buscar', 1));
    }

    await ctx.react('🔍');
    let videoInfo;
    try {
      videoInfo = await searchMedia(query);
    } catch {
      await ctx.react('❌');
      return ctx.reply(`『 ⚠️ 』 *SIN RESULTADOS*\n\n> No encontré nada en YouTube 😢 Probá con otro título.`);
    }

    const videoId = videoInfo.id;
    const buttons = [
      { type: 'quick_reply', text: '🎵 Audio', id: `${prefix}playdl audio ${videoId}` },
      { type: 'quick_reply', text: '🎬 Video', id: `${prefix}playdl video ${videoId}` }
    ];

    await ctx.sock.sendButtons(ctx.chat, {
      text: `╔━᳀『 ▶️ *YOUTUBE PLAY* 』═᳀\n⌬ *Título:* ${videoInfo.title}\n⌬ *Duración:* ${videoInfo.duration}\n⌬ Elige el formato para recibirlo en documento:\n╚═━═━═━═━═━═━═━═᳀`,
      footer: ZenConfig.botName,
      image: videoInfo.thumbnail,
      buttons
    });
  });

export const playDlHandler = new ZenCommand('playdl')
  .setHidden(true)
  .setCooldown(3)
  .setCategory('Descargas')
  .requireRegistration()
  .onExecute(async (ctx) => {
    const user = await ctx.getUser();
    const type = ctx.args[0];
    const videoId = ctx.args[1];

    if (!type || !videoId) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *FORMATO INVÁLIDO*\n\n> Uy, algo no cuadra 🤨\n> Usá: ${ZenConfig.prefix}playdl audio <id>`);
    }

    if ((user.kogen || 0) < 1) {
      await ctx.react('⚠️');
      return ctx.reply(V.kogen.insufficient('descargar', 1));
    }

    await ctx.react('⏳');
    const isAudio = type === 'audio' || type.includes('mp3');
    const ext = isAudio ? 'mp3' : 'mp4';
    const mime = isAudio ? 'audio/mpeg' : 'video/mp4';
    const tmpDir = path.resolve('./tmp');

    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

    const rawFilePath = path.join(tmpDir, `raw_${Date.now()}_${Math.random().toString(36).substring(7)}.${isAudio ? 'tmp' : 'mp4'}`);
    const optFilePath = path.join(tmpDir, `play_${Date.now()}_${Math.random().toString(36).substring(7)}.mp3`);

    try {
      const dl = await downloadYoutube(videoId, isAudio ? 'audio' : 'video', rawFilePath);

      if (!fs.existsSync(rawFilePath) || fs.statSync(rawFilePath).size < 1000) {
        throw new Error('Archivo corrupto');
      }

      let finalPath = rawFilePath;
      if (isAudio && dl.source !== 'hikari') {
        const compressed = await compressAudio(rawFilePath, optFilePath);
        if (compressed && fs.existsSync(optFilePath) && fs.statSync(optFilePath).size > 1000) {
          finalPath = optFilePath;
        } else if (dl.source === 'senna') {
          throw new Error('Conversión fallida');
        }
      }

      let dlTitle = dl.title || 'YouTube Media';
      if (!dl.title) {
        try {
          const info = await searchMedia(videoId);
          dlTitle = info.title;
        } catch {}
      }

      const safeName = `${sanitizeFilename(dlTitle)}.${ext}`;
      await ctx.sock.sendMessage(ctx.chat, {
        document: { url: finalPath },
        mimetype: mime,
        fileName: safeName,
        caption: isAudio ? `🎧 *${dlTitle}*` : `🎬 *${dlTitle}*`
      }, { quoted: ctx.rawMsg });

      user.kogen = Math.max(0, (user.kogen || 0) - 1);
      await user.save();
      await ctx.react('✅');
      await ctx.reply(V.kogen.used());
    } catch {
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> El servidor no me dejó descargarlo 😤 Probá de nuevo.`);
    } finally {
      await rm(rawFilePath, { force: true }).catch(() => {});
      await rm(optFilePath, { force: true }).catch(() => {});
    }
  });
