import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { fgetDownload } from '../../lib/scraping/facebook.js';
import { enviarVideoRemoto, enviarAudioRemoto } from '../../lib/media/enviar-red.js';

export default new ZenCommand('facebook2')
  .addAlias('fb2', 'fbdl2', 'facebookdl2')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link>')
  .onExecute(async (ctx) => {
    const [url] = ctx.args;
    const prefix = ZenConfig.prefix;
    if (!url) {
      await ctx.react('📘');
      return ctx.reply(`📘 *FACEBOOK 2 (FGET)*\n\n‣ *Uso:* ${prefix}${ctx.commandName} <link>\n> _Ejemplo: ${prefix}${ctx.commandName} https://facebook.com/..._`);
    }
    if (!url.includes('facebook.com')) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *ENLACE INVÁLIDO*\n\n> Asegurate de que sea un enlace de Facebook.`);
    }

    await ctx.react('⏳');
    try {
      const data = await fgetDownload(url);
      const downloads = Array.isArray(data.downloads) ? data.downloads : [];
      const bestVideo = downloads.find((d) => d.type === 'video') || downloads[0];
      const bestAudio = downloads.find((d) => d.type === 'audio');
      if (!bestVideo && !bestAudio) throw new Error('No encontré enlaces de descarga.');
      const target = bestVideo || bestAudio;
      const caption = `📘 *FACEBOOK*\n‣ *Título:* ${data.title || 'Facebook Video'}\n‣ *Calidad:* ${target.quality || 'HD'}`;
      if (target.type === 'audio') {
        await enviarAudioRemoto(ctx, target.url, { caption, fileName: 'facebook.mp3' });
      } else {
        await enviarVideoRemoto(ctx, target.url, { caption });
      }
      await ctx.react('✅');
    } catch (e) {
      console.error('[facebook2]', e?.message || e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> ${e?.message || 'No pude bajar ese video de Facebook.'}`);
    }
  });
