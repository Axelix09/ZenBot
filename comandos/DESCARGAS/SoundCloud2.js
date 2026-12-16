import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { soundcloudDownload } from '../../lib/scraping/soundcloud.js';
import { enviarAudioRemoto } from '../../lib/media/enviar-red.js';

export default new ZenCommand('soundcloud2')
  .addAlias('sc2', 'scdl2')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link>')
  .onExecute(async (ctx) => {
    const [url] = ctx.args;
    const prefix = ZenConfig.prefix;
    if (!url) {
      await ctx.react('☁️');
      return ctx.reply(`☁️ *SOUNDCLOUD 2 (API DIRECTA)*\n\n‣ *Uso:* ${prefix}${ctx.commandName} <link>`);
    }
    if (!url.includes('soundcloud.com')) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *ENLACE INVÁLIDO*\n\n> Asegurate de que sea un enlace de SoundCloud.`);
    }

    await ctx.react('⏳');
    try {
      const data = await soundcloudDownload(url);
      if (!data?.url) throw new Error('SoundCloud no devolvió un enlace de descarga.');
      await enviarAudioRemoto(ctx, data.url, {
        fileName: `${(data.title || 'soundcloud').replace(/[\\/:*?"<>|]/g, '_').slice(0, 80)}.${data.ext || 'mp3'}`,
        caption: `☁️ *SoundCloud*\n‣ ${data.title || 'Track'}\n‣ ${data.author || ''}`
      });
      await ctx.react('✅');
    } catch (e) {
      console.error('[soundcloud2]', e?.message || e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> ${e?.message || 'No pude descargar de SoundCloud.'}`);
    }
  });
