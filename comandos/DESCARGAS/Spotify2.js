import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { dkSpotifyDlDownload, dkSpotifySearch } from '../../lib/services/lux.js';
import { enviarAudioDocumentoRemoto } from '../../lib/media/enviar-red.js';

const isSpotifyUrl = (value) => /^https?:\/\/open\.spotify\.com\//i.test(String(value || '').trim());

export default new ZenCommand('spotify2')
  .addAlias('sp2', 'spotifydl2')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<canción o link>')
  .onExecute(async (ctx) => {
    const query = ctx.args.join(' ').trim();
    const prefix = ZenConfig.prefix;
    if (!query) {
      await ctx.react('🎵');
      return ctx.reply(`🎵 *SPOTIFY 2 (DK)*\n\n‣ *Uso:* ${prefix}${ctx.commandName} <canción o link>\n> _Ejemplo: ${prefix}${ctx.commandName} sia snowman_`);
    }

    await ctx.react('⏳');
    try {
      let trackUrl = isSpotifyUrl(query) ? query : null;
      if (!trackUrl) {
        const results = await dkSpotifySearch(query, 1);
        trackUrl = results[0]?.url;
      }
      if (!trackUrl) throw new Error('No encontré el track en Spotify.');
      const items = await dkSpotifyDlDownload(trackUrl, 1);
      const item = items[0];
      if (!item?.url) throw new Error('No se pudo descargar el audio.');
      const fileName = `${(item.title || 'spotify').replace(/[\\/:*?"<>|]/g, '_').slice(0, 80)}.mp3`;
      await enviarAudioDocumentoRemoto(ctx, item.url, {
        fileName,
        caption: `🎧 *${item.title || 'Spotify'}*${item.artist ? `\n👤 ${item.artist}` : ''}`
      });
      await ctx.react('✅');
    } catch (e) {
      console.error('[spotify2]', e?.message || e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> ${e?.message || 'No pude descargar el track de Spotify.'}`);
    }
  });
