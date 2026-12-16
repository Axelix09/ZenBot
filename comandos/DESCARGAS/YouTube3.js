import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { cnvConvert } from '../../lib/scraping/cnv.js';
import { ytsearch } from '../../lib/scraping/extras.js';
import { extractVideoId } from '../../lib/scraping/youtube.js';
import { enviarVideoRemoto } from '../../lib/media/enviar-red.js';

async function resolverVideo(query) {
  const id = extractVideoId(query);
  if (id) return `https://youtu.be/${id}`;
  const [first] = await ytsearch(query, 1);
  const found = first?.id || extractVideoId(first?.url);
  if (!found) throw new Error('No encontré videos para esa búsqueda.');
  return `https://youtu.be/${found}`;
}

export default new ZenCommand('youtube3')
  .addAlias('yt3', 'ytvideo3', 'ytdl3')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link o búsqueda>')
  .onExecute(async (ctx) => {
    const query = ctx.args.join(' ').trim();
    const prefix = ZenConfig.prefix;
    if (!query) {
      await ctx.react('🎬');
      return ctx.reply(`🎬 *YOUTUBE 3 (CNV)*\n\n‣ *Uso:* ${prefix}${ctx.commandName} <link o búsqueda>\n> _Ejemplo: ${prefix}${ctx.commandName} https://youtu.be/..._`);
    }

    await ctx.react('⏳');
    try {
      const link = await resolverVideo(query);
      const media = await cnvConvert({ link, format: 'mp4' });
      if (!media?.url) throw new Error('CNV no entregó el enlace multimedia.');
      await enviarVideoRemoto(ctx, media.url, {
        caption: `🎬 *${media.title || 'Video de YouTube'}*\n> CNV`,
        headers: media.downloadHeaders || {}
      });
      await ctx.react('✅');
    } catch (e) {
      console.error('[youtube3]', e?.message || e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> ${e?.message || 'No pude descargar con CNV.'}`);
    }
  });
