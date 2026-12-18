import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { soundcloudTrack } from '../../lib/services/lux.js';
import { soundcloudDownload } from '../../lib/scraping/soundcloud.js';
import { enviarAudioRemoto } from '../../lib/media/enviar-red.js';

export default new ZenCommand('soundcloud')
  .addAlias('sc', 'scdl', 'soundclouddl')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link>')
  .onExecute(async (ctx) => {
    const [url] = ctx.args;
    const prefix = ZenConfig.prefix;
    if (!url) {
      await ctx.react('☁️');
      return ctx.reply(`☁️ *SOUNDCLOUD DOWNLOAD*\n\n‣ *Uso:* ${prefix}${ctx.commandName} <link>\n> _Ejemplo: ${prefix}${ctx.commandName} https://soundcloud.com/..._`);
    }
    if (!url.includes('soundcloud.com')) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *ENLACE INVÁLIDO*\n\n> Asegurate de que sea un enlace de SoundCloud.`);
    }

    await ctx.react('⏳');
    try {
      const data = await soundcloudTrack(url);
      if (!data?.url) throw new Error('No se encontró stream de audio.');
      await enviarAudioRemoto(ctx, data.url, {
        fileName: `${(data.title || 'soundcloud').replace(/[\\/:*?"<>|]/g, '_').slice(0, 80)}.mp3`,
        caption: `☁️ *SoundCloud*\n‣ ${data.title || 'Track'}\n‣ ${data.author || ''}`
      });
      await ctx.react('✅');
    } catch (e) {
      console.error('[soundcloud]', e?.message || e);
      try {
        const data = await soundcloudDownload(url);
        if (!data?.url) throw new Error('SoundCloud no devolvió un enlace de descarga.');
        await enviarAudioRemoto(ctx, data.url, {
          fileName: `${(data.title || 'soundcloud').replace(/[\\/:*?"<>|]/g, '_').slice(0, 80)}.${data.ext || 'mp3'}`,
          caption: `☁️ *SoundCloud*\n‣ ${data.title || 'Track'}\n‣ ${data.author || ''}`
        });
        await ctx.react('✅');
        return;
      } catch (fallbackError) {
        console.error('[soundcloud fallback]', fallbackError?.message || fallbackError);
      }
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> ${e?.message || 'No pude descargar de SoundCloud.'}`);
    }
  });
