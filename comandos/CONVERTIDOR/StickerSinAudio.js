import { ZenCommand } from '../../lib/core/factory.js';
import { downloadMediaBuffer } from '../../lib/media/sticker.js';
import { findQuoted, tipoDe, tipoMedia, unwrap } from '../../lib/media/quotedMedia.js';

export default new ZenCommand('ssin')
  .addAlias('saoff', 'sinaudio')
  .setCooldown(5)
  .setCategory('convertidores')
  .requireRegistration()
  .setUsage('Respondé a un sticker para mandarlo sin sonido')
  .onExecute(async (ctx) => {
    const citado = unwrap(findQuoted(ctx.rawMsg.message) || {});
    const propio = unwrap(ctx.rawMsg.message);
    const fuente = [{ media: propio }, { media: citado }]
      .map((f) => ({ tipo: tipoDe(f.media), media: f.media }))
      .find((f) => f.tipo === 'stickerMessage');

    if (!fuente) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』*STICKER REQUERIDO*\n\n` +
        `> Respondé a un sticker para mandarlo limpio, sin el sonido 🤫`
      );
    }

    const teniaAudio = Boolean(fuente.media.stickerMessage?.audioMessage);
    await ctx.react('⏳');

    try {
      const buffer = Buffer.from(await ctx.sock.downloadMedia(fuente.media, tipoMedia(fuente.tipo)));

      await ctx.sock.sendMessage(ctx.chat, {
        sticker: buffer,
        contextInfo: { mentionedJid: [ctx.sender] }
      }, { quoted: ctx.rawMsg });

      await ctx.react(teniaAudio ? '🔇' : '✅');
      if (teniaAudio) {
        return ctx.reply(`🔇 *Audio eliminado.* Ese sticker quedó mudo.`);
      }
    } catch (error) {
      console.error(`[ssin] Error: ${error?.message || error}`);
      await ctx.react('❌');
      return ctx.reply(
        `『 ❌ 』*ERROR*\n\n` +
        `> No pude procesar ese sticker 😵‍💫 Probá con otro.`
      );
    }
  });
