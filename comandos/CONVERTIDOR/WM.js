import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { addExif } from '../../lib/media/sticker.js';
import { audioOpusDesdeMedia, duracionDeWebp, esWebpAnimado, DURACION_MAXIMA, sendStickerWithAudio } from '../../lib/media/audioSticker.js';
import { findQuoted, unwrap } from '../../lib/media/quotedMedia.js';

export default new ZenCommand('wm')
  .addAlias('take', 'watermark', 'stickerinfo', 'setwm')
  .setCooldown(2)
  .setCategory('convertidores')
  .requireRegistration()
  .setUsage('<pack | autor>')
  .onExecute(async (ctx) => {
    const text = ctx.args.join(' ');
    const prefix = ZenConfig.prefix;
    const citado = unwrap(findQuoted(ctx.rawMsg.message) || {});
    const propio = unwrap(ctx.rawMsg.message);
    const sticker = [{ media: propio }, { media: citado }]
      .map((media) => media.media.stickerMessage ? media.media : null)
      .find(Boolean);
    const user = await ctx.getUser();
    const userName = user.name || user.nickname || 'Usuario';

    if (!sticker) {
      await ctx.react('⚠️');
      return ctx.reply(
        `〖 ⚠️ 〗 *STICKER REQUERIDO*\n\n> Eso no me cierra 😵‍💫\n\n` +
        `> Respondé a un sticker para editarle el nombre 🧐\n` +
        `> _Ejemplo: ${prefix}wm MiPack | MiAutor_`
      );
    }

    let author = `Para: ${userName}`;
    let packname = `Creado por ${ZenConfig.botName}`;

    if (text?.trim()) {
      const partes = text.split('|').map(s => s.trim());
      if (partes[0]) packname = partes[0];
      if (partes[1]) author = partes[1];
    }

    await ctx.react('⏳');

    try {
      const buffer = Buffer.from(await ctx.sock.downloadMedia(sticker, 'sticker'));
      const stickerBuf = await addExif(buffer, packname, author);

      const audioEmbebido = sticker.stickerMessage.audioMessage;
      if (audioEmbebido) {
        const audio = Buffer.from(await ctx.sock.downloadMedia({ audioMessage: audioEmbebido }, 'audio'));
        // El clip tiene que durar lo mismo que la animación del sticker.
        const duracionSticker = (await duracionDeWebp(stickerBuf).catch(() => null))
          || Math.min(Number(audioEmbebido.seconds) || DURACION_MAXIMA, DURACION_MAXIMA);
        const { audio: audioOpus } = await audioOpusDesdeMedia(audio, { duracion: duracionSticker });
        await sendStickerWithAudio(ctx.sock, ctx.chat, {
          sticker: stickerBuf,
          audio: audioOpus,
          animated: esWebpAnimado(stickerBuf),
          seconds: duracionSticker,
          quoted: ctx.rawMsg
        });
      } else {
        await ctx.sock.sendMessage(ctx.chat, { sticker: stickerBuf }, { quoted: ctx.rawMsg });
      }

      await ctx.react('✅');
      return ctx.reply(
        `〖 ✅ 〗 *STICKER EDITADO*\n\n` +
        `✧ *Pack:* ${packname}\n` +
        `✧ *Autor:* ${author}`
      );
    } catch (error) {
      console.error(`[wm] Error: ${error?.message || error}`);
      await ctx.react('❌');
      return ctx.reply(
        `〖 ❌ 〗 *ERROR AL EDITAR*\n\n` +
        `> No pude editar el sticker 😵`
      );
    }
  });
