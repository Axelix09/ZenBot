import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { threadsDownload } from '../../lib/scraping/threads.js';
import { enviarVideoRemoto, enviarImagenRemota } from '../../lib/media/enviar-red.js';

export default new ZenCommand('threads2')
  .addAlias('th2', 'threadsdl2')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link>')
  .onExecute(async (ctx) => {
    const [url] = ctx.args;
    const prefix = ZenConfig.prefix;
    if (!url) {
      await ctx.react('🧵');
      return ctx.reply(`🧵 *THREADS 2 (SSSTHREADS)*\n\n‣ *Uso:* ${prefix}${ctx.commandName} <link>\n> _Ejemplo: ${prefix}${ctx.commandName} https://www.threads.net/..._`);
    }
    if (!/threads\.net|threads\.com/i.test(url)) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *ENLACE INVÁLIDO*\n\n> Asegurate de que sea un enlace de Threads.`);
    }

    await ctx.react('⏳');
    try {
      const data = await threadsDownload(url);
      const videoUrl = data?.hd || data?.sd || data?.video || (Array.isArray(data?.videos) ? data.videos[0]?.url : null);
      const images = [data?.image, ...(Array.isArray(data?.images) ? data.images : [])]
        .map((item) => (typeof item === 'string' ? item : item?.url)).filter(Boolean);
      if (!videoUrl && !images.length) throw new Error('No encontré media en ese post.');
      if (videoUrl) {
        await enviarVideoRemoto(ctx, videoUrl, { caption: '🧵 *THREADS*\n‣ *Video*' });
      } else {
        for (let i = 0; i < images.length; i++) {
          await enviarImagenRemota(ctx, images[i], { caption: i === 0 ? '🧵 *THREADS*\n‣ *Imagen*' : '' });
        }
      }
      await ctx.react('✅');
    } catch (e) {
      console.error('[threads2]', e?.message || e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> ${e?.message || 'No pude descargar de Threads.'}`);
    }
  });
