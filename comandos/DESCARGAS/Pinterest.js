import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { sendAlbum } from '../../lib/messaging/album.js';
import { pinvid, convertHlsToMp4 } from '../../lib/scraping/pinterest.js';

export default new ZenCommand('pinvid')
  .addAlias('pin2')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<búsqueda>')
  .onExecute(async (ctx) => {
    const query = ctx.args.join(' ').trim();
    const prefix = ZenConfig.prefix;

    if (!query) {
      await ctx.react('📌');
      return ctx.reply(
        `📌 *PINTEREST VIDEO*\n\n` +
        `‣ *Uso:* ${prefix}pinvid <búsqueda>\n` +
        `> _Ejemplo: ${prefix}pinvid gatos_`
      );
    }

    await ctx.react('⏳');

    try {
      const videos = await pinvid(query, 4);
      if (!Array.isArray(videos) || !videos.length) {
        await ctx.react('❌');
        return ctx.reply(`『 ❌ 』 *SIN VIDEOS*\n\n> No encontré videos de *${query}* en Pinterest 🥲 Probá con otras palabras.`);
      }

      const items = [];
      for (const v of videos) {
        try {
          const buf = await convertHlsToMp4(v.url);
          items.push({
            video: buf,
            caption: items.length === 0 ? `📌 *PINTEREST VIDEO*\n🔍 *${query}*` : ''
          });
        } catch (e) {}
      }

      if (!items.length) throw new Error('No se pudo convertir ningún video.');

      await sendAlbum(ctx, items.map((it) => async () => it));
      await ctx.react('✅');
    } catch (e) {
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> No pude descargar de Pinterest 🥲 Probá de nuevo.`);
    }
  });
