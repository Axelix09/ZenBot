import { ZenCommand } from '../../lib/core/factory.js';
import { findQuoted, findQuotedContext } from '../../lib/media/quotedMedia.js';
import {
  stickerMessageDe,
  stickerSonoroDe,
  stickerSonoroRecordado
} from '../../lib/media/audioSticker.js';

export default new ZenCommand('saa')
  .addAlias('saaudio', 'extraersa')
  .setCooldown(3)
  .setCategory('convertidores')
  .requireRegistration()
  .setUsage('Respondé a un sticker con sonido para extraer su audio')
  .onExecute(async (ctx) => {
    const contexto = findQuotedContext(ctx.rawMsg.message);
    const citado = contexto?.quotedMessage || findQuoted(ctx.rawMsg.message) || {};
    const sticker = stickerMessageDe(citado) || stickerMessageDe(ctx.rawMsg.message);
    const recordado = stickerSonoroRecordado(contexto?.stanzaId, sticker);
    const embebido = stickerSonoroDe(citado)?.audioMessage
      || stickerSonoroDe(ctx.rawMsg.message)?.audioMessage
      || recordado?.audioMessage
      || null;

    if (!embebido && !recordado?.audio) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』*SIN AUDIO ADENTRO*\n\n` +
        `> Respondé a un sticker con sonido para extraer su audio 🎧\n` +
        `> Los stickers normales no tienen audio adentro 🤔`
      );
    }

    await ctx.react('⏳');

    try {
      const buffer = recordado?.audio?.length
        ? recordado.audio
        : Buffer.from(await ctx.sock.downloadMedia({ audioMessage: embebido }, 'audio'));

      await ctx.sock.sendMessage(ctx.chat, {
        audio: buffer,
        mimetype: 'audio/ogg; codecs=opus',
        ptt: true,
        seconds: embebido?.seconds || recordado?.seconds || undefined,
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
