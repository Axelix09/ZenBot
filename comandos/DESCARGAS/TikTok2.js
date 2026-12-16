import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { tiktokDownload } from '../../lib/scraping/tiktok.js';
import { enviarVideoRemoto, enviarImagenRemota, enviarAudioRemoto } from '../../lib/media/enviar-red.js';

export default new ZenCommand('tiktok2')
  .addAlias('ttk2', 'tt2', 'tiktokdl2')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link>')
  .onExecute(async (ctx) => {
    const [url] = ctx.args;
    const prefix = ZenConfig.prefix;
    if (!url) {
      await ctx.react('🎵');
      return ctx.reply(`🎵 *TIKTOK 2 (TIKWM)*\n\n‣ *Uso:* ${prefix}${ctx.commandName} <link>\n> _Ejemplo: ${prefix}${ctx.commandName} https://tiktok.com/..._`);
    }
    if (!/tiktok\.com|vt\.tiktok/i.test(url)) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *ENLACE INVÁLIDO*\n\n> Asegurate de que sea un enlace de TikTok.`);
    }

    await ctx.react('⏳');
    try {
      const data = await tiktokDownload(url);
      const title = data?.title || 'TikTok Media';
      if (Array.isArray(data?.images) && data.images.length) {
        for (let i = 0; i < data.images.length; i++) {
          await enviarImagenRemota(ctx, data.images[i], { caption: i === 0 ? `🎵 *TIKTOK*\n‣ 📝 ${title}` : '' });
        }
        if (data.music) await enviarAudioRemoto(ctx, data.music, { fileName: 'tiktok.mp3' });
      } else {
        const videoUrl = data?.download?.hd || data?.download?.sd || data?.download?.hdApi || data?.videoUrl || data?.download;
        if (!videoUrl) throw new Error('No se encontró URL de descarga de video.');
        await enviarVideoRemoto(ctx, videoUrl, { caption: `🎵 *TIKTOK*\n‣ 📝 ${title}` });
      }
      await ctx.react('✅');
    } catch (e) {
      console.error('[tiktok2]', e?.message || e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> ${e?.message || 'No pude descargar de TikTok.'}`);
    }
  });
