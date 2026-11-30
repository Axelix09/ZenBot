import { ZenCommand } from '../../lib/core/factory.js';
import { findQuoted, tipoDe, unwrap } from '../../lib/media/quotedMedia.js';

export default new ZenCommand('saa')
  .addAlias('saaudio', 'extraersa')
  .setCooldown(5)
  .setCategory('convertidores')
  .requireRegistration()
  .setUsage('Respondé a un sticker con sonido para extraer su audio')
  .onExecute(async (ctx) => {
    const citado = unwrap(findQuoted(ctx.rawMsg.message) || {});
    const propio = unwrap(ctx.rawMsg.message);
    const sticker = [{ media: propio }, { media: citado }]
      .map((media) => media.media.stickerMessage ? media.media : null)
      .find(Boolean);

    const embebido = sticker?.stickerMessage?.audioMessage;
    if (!embebido) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』*SIN AUDIO ADENTRO*\n\n` +
        `> Respondé a un sticker con sonido para extraer su audio 🎧\n` +
        `> Los stickers normales no tienen audio adentro 🤔`
      );
    }

    await ctx.react('⏳');

    try {
      const buffer = Buffer.from(await ctx.sock.downloadMedia({ audioMessage: embebido }, 'audio'));

      await ctx.sock.sendMessage(ctx.chat, {
        audio: buffer,
        mimetype: 'audio/ogg; codecs=opus',
        ptt: true,
        seconds: embebido.seconds || undefined,
        contextInfo: { mentionedJid: [ctx.sender] }
      }, { quoted: ctx.rawMsg });

      await ctx.react('✅');
    } catch (error) {
      console.error(`[saa] Error: ${error?.message || error}`);
      await ctx.react('❌');
      return ctx.reply(
        `『 ❌ 』*ERROR*\n\n` +
        `> No pude extraer el audio de ese sticker 😵‍💫 Probá de nuevo.`
      );
    }
  });
