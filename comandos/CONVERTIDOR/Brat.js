import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { stickerFromBuffer } from '../../lib/media/sticker.js';
import { generateBrat, generateBratVideo } from '../../lib/scraping/brat.js';

const TEMAS = ['green', 'white', 'black', 'pink', 'blue', 'red', 'yellow', 'purple', 'orange', 'gray'];
const ALIAS_TEMA = { rojo: 'red', rosa: 'pink', azul: 'blue', negro: 'black', blanco: 'white', verde: 'green', amarillo: 'yellow', morado: 'purple', naranja: 'orange', gris: 'gray' };

function resolverTema(entrada) {
  const [primera, ...resto] = entrada.split(/\s+/);
  const tema = TEMAS.find((t) => t === primera.toLowerCase() || ALIAS_TEMA[primera.toLowerCase()]);
  const texto = tema ? resto.join(' ').trim() : entrada;
  return { tema: tema || (ALIAS_TEMA[primera.toLowerCase()] || null), texto };
}

export default new ZenCommand('brat')
  .addAlias('bratvid', 'brattext', 'bratsticker', 'bratvideo')
  .setCooldown(3)
  .setCategory('Convertidores')
  .setUsage('<texto>')
  .onExecute(async (ctx) => {
    const text = ctx.args.join(' ').trim();
    const isVideo = ctx.commandName === 'bratvid' || ctx.commandName === 'bratvideo';
    const prefix = ZenConfig.prefix;
    const user = await ctx.getUser();
    const userName = user.name || user.nickname || 'Usuario';

    if (!text) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *TEXTO REQUERIDO*\n\n` +
        `✦ *Uso (estático):* ${prefix}brat [texto]\n` +
        `✦ *Uso (animado):* ${prefix}bratvid [texto]\n` +
        `✦ *Ejemplo:* ${prefix}brat Hola\n\n` +
        `> _Genera sticker con estilo BRAT 😵_`
      );
    }

    const { tema, texto: finalText } = resolverTema(text);
    if (!finalText) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *TEXTO REQUERIDO*\n\n> Falta el texto.`);
    }
    if (finalText.length > 100) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *TEXTO MUY LARGO*\n\n> Máximo 100 caracteres.`);
    }

    await ctx.react('⏳');

    try {
      const buf = isVideo
        ? await generateBratVideo(finalText, tema || 'white')
        : await generateBrat(finalText, tema || 'white');

      let stickerBuf = await stickerFromBuffer(buf, { isVideo, userName, forceAnimated: isVideo });

      await ctx.react('✅');

      await ctx.sock.sendMessage(ctx.chat, {
        sticker: stickerBuf
      }, { quoted: ctx.rawMsg });

    } catch (e) {
      await ctx.react('❌');
      return ctx.reply(
        `『 ❌ 』 *ERROR AL GENERAR*\n\n` +
        `> No pude generar tu sticker BRAT\n` +
        `> ${String(e?.message || '').slice(0, 120)}`
      );
    }
  });
