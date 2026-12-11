import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { luxMedia } from '../../lib/services/lux.js';

export default new ZenCommand('attp2')
  .addAlias('attpnegro', 'textgif2')
  .setCooldown(3)
  .setCategory('Convertidores')
  .setUsage('<texto>')
  .onExecute(async (ctx) => {
    const [text] = ctx.args;
    const prefix = ZenConfig.prefix;

    if (!text) {
      await ctx.react('⚠️');
      return ctx.reply(
        `〠 ✒️ 〣 *TEXTO REQUERIDO*\n\n` +
        `✦ *Uso:* ${prefix}attp2 [texto]\n` +
        `✦ *Ejemplo:* ${prefix}attp2 Hola\n\n` +
        `> _Genera un sticker animado en blanco y negro, letra por letra ✒️_`
      );
    }

    await ctx.react('⏳');

    try {
      const gif = await luxMedia('/api/canvas/attp2', { text }, { timeout: 30000 });
      if (!gif?.length) throw new Error('sin gif');

      await ctx.react('✅');

      await ctx.sock.sendMessage(ctx.chat, {
        sticker: gif
      }, { quoted: ctx.rawMsg });
    } catch {
      await ctx.react('❌');
      return ctx.reply(
        `〠 ❌ 〣 *ERROR AL GENERAR*\n\n` +
        `> No pude generar el sticker animado\n` +
        `> Probá con otro texto o más tarde 🙏`
      );
    }
  });
