import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { stickerFromBuffer } from '../../lib/media/sticker.js';

// APIs usadas por Kirito-Bot-MD: estático (bratapi-ochre) y animado (skyzxu).
const API_ESTATICO = 'https://bratapi-ochre.vercel.app/api/v1/generate';
const API_ANIMADO = 'https://skyzxu-brat.hf.space/brat-animated';
const TIMEOUT = 30000;

async function generarBrat(texto, animado) {
  const base = animado ? API_ANIMADO : API_ESTATICO;
  const res = await fetch(`${base}?text=${encodeURIComponent(texto)}`, { signal: AbortSignal.timeout(TIMEOUT) });
  if (!res.ok) throw new Error(`la API de brat respondió HTTP ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  if (!buffer.length) throw new Error('la API de brat devolvió un contenido vacío');
  return buffer;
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

    await ctx.react('⏳');

    try {
      const buf = await generarBrat(text, isVideo);
      const stickerBuf = await stickerFromBuffer(buf, { isVideo, userName, forceAnimated: isVideo });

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
