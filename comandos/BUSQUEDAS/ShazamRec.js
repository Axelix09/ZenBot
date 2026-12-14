import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { shazamRecognize, shazamRecognizeVideo } from '../../lib/services/lux.js';

function formatoTrack(t) {
  const lineas = [
    `🎵 *${t.title}*`,
    `👤 ${t.artist || 'Desconocido'}`,
    t.album && `💿 ${t.album}`,
    t.genre && `🎶 ${t.genre}`,
    t.url && `🔗 ${t.url}`
  ].filter(Boolean);
  return lineas.join('\n');
}

export default new ZenCommand('shazamrec')
  .addAlias('shazamid', 'identificarshazam', 'shazamidentify')
  .setCooldown(10)
  .setCategory('Busquedas')
  .setUsage('(responder a audio/video)')
  .onExecute(async (ctx) => {
    const quoted = ctx.rawMsg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    if (!quoted) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *MEDIA REQUERIDA*\n\n` +
        `> Respondé a un audio o video para identificarlo con Shazam`
      );
    }

    const mtype = Object.keys(quoted)[0] || '';
    const mediaMsg = quoted[mtype];
    const mime = mediaMsg?.mimetype || '';
    const esVideo = /video/i.test(mime);
    const esAudio = /audio/i.test(mime);

    if (!esVideo && !esAudio) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *AUDIO O VIDEO REQUERIDO*\n\n` +
        `> Respondé a un audio o video para identificarlo`
      );
    }

    await ctx.react('⏳');
    await ctx.reply(`『 ⏳ 』 *Identificando...*\n\n> Analizando con Shazam 🎶`);

    try {
      const buffer = Buffer.from(await ctx.sock.downloadMedia(mediaMsg, esVideo ? 'video' : 'audio'));
      const res = esVideo ? await shazamRecognizeVideo(buffer) : await shazamRecognize(buffer);
      if (!res) {
        await ctx.react('❌');
        return ctx.reply(`『 ❌ 』 *SIN RESULTADO*\n\n> No pude identificar la canción 😢`);
      }
      await ctx.react('✅');
      return ctx.reply(`『 🎵 』 *SHAZAM IDENTIFY*\n\n${formatoTrack(res)}`);
    } catch (e) {
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR*\n\n> ${e?.message || 'No pude identificar la canción ahora 😔'}`);
    }
  });
