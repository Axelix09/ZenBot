import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { igDownload } from '../../lib/scraping/instagram.js';
import { enviarVideoRemoto, enviarImagenRemota } from '../../lib/media/enviar-red.js';

export default new ZenCommand('instagram2')
  .addAlias('ig2', 'igdl2', 'instagramdl2')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link>')
  .onExecute(async (ctx) => {
    const [url] = ctx.args;
    const prefix = ZenConfig.prefix;
    if (!url) {
      await ctx.react('📸');
      return ctx.reply(`📸 *INSTAGRAM 2 (SNAPINSTA)*\n\n‣ *Uso:* ${prefix}${ctx.commandName} <link>\n> _Ejemplo: ${prefix}${ctx.commandName} https://instagram.com/..._`);
    }
    if (!url.includes('instagram.com')) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *ENLACE INVÁLIDO*\n\n> Asegurate de que sea un enlace de Instagram.`);
    }

    await ctx.react('⏳');
    try {
      const data = await igDownload(url);
      const items = (data?.items || []).filter((i) => i?.url).slice(0, 6);
      if (!items.length) throw new Error('No encontré media en ese enlace.');
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const caption = i === 0 ? `📸 *INSTAGRAM*\n‣ *Tipo:* ${item.type === 'video' ? 'Video' : 'Imagen'}\n‣ *Calidad:* ${item.quality || 'HD'}` : '';
        if (item.type === 'video') await enviarVideoRemoto(ctx, item.url, { caption });
        else await enviarImagenRemota(ctx, item.url, { caption });
      }
      await ctx.react('✅');
    } catch (e) {
      console.error('[instagram2]', e?.message || e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> ${e?.message || 'No pude descargar de Instagram.'}`);
    }
  });
