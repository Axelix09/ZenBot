import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { shazamSearch } from '../../lib/services/lux.js';

export default new ZenCommand('shazam')
  .addAlias('shazamsearch', 'buscarshazam')
  .setCooldown(5)
  .setCategory('Busquedas')
  .setUsage('<canción>')
  .onExecute(async (ctx) => {
    const text = ctx.args.join(' ').trim();
    if (!text) {
      await ctx.react('🎵');
      return ctx.reply(
        `『 🎵 』 *SHAZAM SEARCH*\\n\\n` +
        `✦ *Uso:* ${ZenConfig.prefix}${ctx.commandName} [canción]\\n` +
        `✦ *Ejemplo:* ${ZenConfig.prefix}${ctx.commandName} sia snowman\\n\\n` +
        `> _Busca canciones en Shazam 🔥_`
      );
    }

    await ctx.react('⏳');
    await ctx.reply(`『 ⏳ 』 *Buscando...*\\n\\n> Buscando en Shazam, aguantame 🎶`);

    try {
      const res = await shazamSearch(text, 5);
      const items = Array.isArray(res) ? res : [];
      if (!items.length) {
        await ctx.react('❌');
        return ctx.reply(`『 ❌ 』 *SIN RESULTADOS*\\n\\n> No encontré canciones para *${text}* 😢 Probá con otro título.`);
      }

      const lines = items.map((t, i) =>
        `${i + 1}. *${t.title}* - ${t.artist}${t.album ? ` (${t.album})` : ''}`
      ).join('\\n');

      await ctx.react('✅');
      return ctx.reply(`『 🎵 』 *SHAZAM*\\n\\n${lines}`);
    } catch (e) {
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR*\\n\\n> No pude buscar en Shazam ahora 😔 Probá de nuevo.`);
    }
  });
