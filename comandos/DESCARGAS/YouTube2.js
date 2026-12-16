import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { ssyoutubeMedia } from '../../lib/scraping/ssyoutube.js';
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

export default new ZenCommand('youtube2')
  .addAlias('yt2', 'ytvideo2', 'ytdl2')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link o búsqueda>')
  .onExecute(async (ctx) => {
    const query = ctx.args.join(' ').trim();
    const prefix = ZenConfig.prefix;
    if (!query) {
      await ctx.react('🎬');
      return ctx.reply(`🎬 *YOUTUBE 2 (SSYouTube)*\n\n‣ *Uso:* ${prefix}${ctx.commandName} <link o búsqueda>\n> _Ejemplo: ${prefix}${ctx.commandName} sia snowman_`);
    }

    await ctx.react('⏳');
    try {
      const url = await resolverVideo(query);
      const media = await ssyoutubeMedia(url, 'video');
      if (!media?.url) throw new Error('SSYouTube no devolvió un enlace de descarga.');
      await enviarVideoRemoto(ctx, media.url, {
        caption: `🎬 *${media.title || 'Video de YouTube'}*\n> SSYouTube`,
        headers: { Referer: 'https://www.ssyoutube-downloader.com/es' }
      });
      await ctx.react('✅');
    } catch (e) {
      console.error('[youtube2]', e?.message || e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> ${e?.message || 'No pude descargar con SSYouTube.'}`);
    }
  });
