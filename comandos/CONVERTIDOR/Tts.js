import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { luxMedia } from '../../lib/services/lux.js';

const VOCES = {
  mx: 'es-MX-DaliaNeural', ar: 'es-AR-ElenaNeural', es: 'es-ES-ElviraNeural',
  co: 'es-CO-GonzaloNeural', cl: 'es-CL-CatalinaNeural', us: 'es-US-AlonsoNeural',
  pe: 'es-PE-CamilaNeural', ve: 'es-VE-SebastianNeural'
};

export default new ZenCommand('tts')
  .addAlias('voz')
  .setCooldown(5)
  .setCategory('Convertidores')
  .setUsage('<texto> [| mx|ar|es|co|cl|us|pe|ve]')
  .onExecute(async (ctx) => {
    const bruto = ctx.args.join(' ').trim();
    const prefix = ZenConfig.prefix;

    if (!bruto) {
      await ctx.react('⚠️');
      return ctx.reply(
        `〠 🗣️ 〣 *TEXTO A VOZ*\n\n` +
        `✦ *Uso:* ${prefix}tts [texto] [| acento]\n` +
        `✦ *Ejemplo:* ${prefix}tts Hola mundo | ar\n` +
        `✦ *Acentos:* mx, ar, es, co, cl, us, pe, ve\n\n` +
        `> _Convierte tu texto en nota de voz 🗣️_`
      );
    }

    if (bruto.length > 620) {
      await ctx.react('⚠️');
      return ctx.reply(`〠 ⚠️ 〣 *TEXTO MUY LARGO*\n\n> Máximo 600 caracteres, mandaste ${bruto.length}.`);
    }

    const [texto, pedido] = bruto.split('|').map((p) => p.trim());
    const acento = (pedido || '').toLowerCase();
    if (pedido && !VOCES[acento]) {
      await ctx.react('⚠️');
      return ctx.reply(`〠 ⚠️ 〣 *ACENTO INVÁLIDO*\n\n> Usá: mx, ar, es, co, cl, us, pe o ve`);
    }
    const voice = VOCES[acento] || 'es-MX-DaliaNeural';

    await ctx.react('⏳');

    try {
      const audio = await luxMedia('/api/canvas/tts', { text: texto, voice }, { timeout: 30000 });
      if (!audio?.length) throw new Error('sin audio');

      await ctx.react('✅');

      await ctx.sock.sendMessage(ctx.chat, {
        audio,
        mimetype: 'audio/mpeg',
        ptt: true
      }, { quoted: ctx.rawMsg });
    } catch {
      await ctx.react('❌');
      return ctx.reply(
        `〠 ❌ 〣 *ERROR AL GENERAR*\n\n` +
        `> No pude generar la voz\n` +
        `> Probá de nuevo en un rato 🙏`
      );
    }
  });
