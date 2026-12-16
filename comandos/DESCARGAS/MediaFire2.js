import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { mediafireDownload } from '../../lib/scraping/mediafire.js';

export default new ZenCommand('mediafire2')
  .addAlias('mf2', 'mfire2')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link>')
  .onExecute(async (ctx) => {
    const [url] = ctx.args;
    const prefix = ZenConfig.prefix;
    if (!url) {
      await ctx.react('📁');
      return ctx.reply(`📁 *MEDIAFIRE 2 (SCRAPER LOCAL)*\n\n‣ *Uso:* ${prefix}${ctx.commandName} <link>`);
    }
    if (!url.includes('mediafire.com')) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *ENLACE INVÁLIDO*\n\n> Asegurate de que sea un enlace de MediaFire.`);
    }

    await ctx.react('⏳');
    try {
      const info = await mediafireDownload(url);
      await ctx.react('✅');
      return ctx.reply(
        `『 📁 』 *MediaFire*\n\n` +
        `📄 *Nombre:* ${info.name}\n` +
        `📦 *Tamaño:* ${info.size}\n` +
        `📅 *Subido:* ${info.uploaded}\n` +
        `🔗 *Enlace:* ${info.download}`
      );
    } catch (e) {
      console.error('[mediafire2]', e?.message || e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR*\n\n> ${e?.message || 'No pude resolver MediaFire.'}`);
    }
  });
