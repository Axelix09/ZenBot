import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { cnvConvert } from '../../lib/scraping/cnv.js';
import { ytsearch } from '../../lib/scraping/extras.js';
import { extractVideoId } from '../../lib/scraping/youtube.js';
import { enviarVideoRemoto, enviarAudioRemoto } from '../../lib/media/enviar-red.js';
import { sanitizeFilename } from '../../lib/media/local-document.js';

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
  .setUsage('<link o búsqueda> [-audio]')
  .onExecute(async (ctx) => {
    const rawArgs = ctx.args.map((a) => String(a));
    const esAudio = rawArgs.some((a) => ['-audio', '-mp3', '--audio', '-a'].includes(a.toLowerCase()));
    const query = rawArgs.filter((a) => !a.startsWith('-')).join(' ').trim();
    const prefix = ZenConfig.prefix;
    if (!query) {
      await ctx.react('🎬');
      return ctx.reply(
        `🎬 *YOUTUBE 3 (CNV)*\n\n` +
        `‣ *Uso:* ${prefix}${ctx.commandName} <link o búsqueda> [-audio]\n` +
        `> _Ejemplo: ${prefix}${ctx.commandName} https://youtu.be/... -audio_`
      );
    }

    await ctx.react('⏳');
    try {
      const link = await resolverVideo(query);
      const media = await cnvConvert({ link, format: esAudio ? 'mp3' : 'mp4' });
      if (!media?.url) throw new Error('CNV no entregó el enlace multimedia.');
      const title = media.title || 'YouTube Media';
      const headers = media.downloadHeaders || {};
      if (esAudio) {
        await enviarAudioRemoto(ctx, media.url, {
          fileName: `${sanitizeFilename(title)}.mp3`,
          caption: `🎧 *${title}*\n> CNV`,
          headers
        });
      } else {
        await enviarVideoRemoto(ctx, media.url, {
          caption: `🎬 *${title}*\n> CNV`,
          headers
        });
      }
      await ctx.react('✅');
    } catch (e) {
      console.error('[youtube3]', e?.message || e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> ${e?.message || 'No pude descargar con CNV.'}`);
    }
  });
