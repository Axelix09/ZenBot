import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { twtDownload } from '../../lib/scraping/twitter.js';
import { enviarVideoRemoto, enviarImagenRemota } from '../../lib/media/enviar-red.js';

export default new ZenCommand('twitter2')
  .addAlias('tw2', 'x2', 'twdl2')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link>')
  .onExecute(async (ctx) => {
    const [url] = ctx.args;
    const prefix = ZenConfig.prefix;
    if (!url) {
      await ctx.react('🐦');
      return ctx.reply(`🐦 *TWITTER/X 2 (X2TWITTER)*\n\n‣ *Uso:* ${prefix}${ctx.commandName} <link>\n> _Ejemplo: ${prefix}${ctx.commandName} https://x.com/..._`);
    }
    if (!/twitter\.com|x\.com|t\.co/i.test(url)) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *ENLACE INVÁLIDO*\n\n> Asegurate de que sea un enlace de X (Twitter).`);
    }

    await ctx.react('⏳');
    try {
      const data = await twtDownload(url);
      const videos = Array.isArray(data?.videos) ? data.videos : [];
      const videoUrl = data?.hd || data?.HD || videos[0]?.url || data?.sd || data?.SD || videos[videos.length - 1]?.url;
      const images = Array.isArray(data?.images)
        ? data.images.map((item) => (typeof item === 'string' ? item : item?.url)).filter(Boolean)
        : [];
      if (!videoUrl && !images.length) throw new Error('Ese tuit no tiene multimedia.');
      if (videoUrl) {
        await enviarVideoRemoto(ctx, videoUrl, { caption: `🐦 *TWITTER/X*\n‣ *Video*` });
      } else {
        for (let i = 0; i < images.length; i++) {
          await enviarImagenRemota(ctx, images[i], { caption: i === 0 ? '🐦 *TWITTER/X*\n‣ *Imagen*' : '' });
        }
      }
      await ctx.react('✅');
    } catch (e) {
      console.error('[twitter2]', e?.message || e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> ${e?.message || 'No pude descargar de Twitter/X.'}`);
    }
  });
