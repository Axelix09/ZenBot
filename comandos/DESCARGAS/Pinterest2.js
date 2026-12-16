import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { pinvid, pinimg, convertHlsToMp4 } from '../../lib/scraping/pinterest.js';
import { enviarVideoRemoto, enviarImagenRemota } from '../../lib/media/enviar-red.js';

export default new ZenCommand('pinterest2')
  .addAlias('pin2', 'pindl2')
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('[video] <búsqueda>')
  .onExecute(async (ctx) => {
    const prefix = ZenConfig.prefix;
    const first = String(ctx.args[0] || '').toLowerCase();
    const esVideo = first === 'video';
    const query = (esVideo ? ctx.args.slice(1) : ctx.args).join(' ').trim();
    if (!query) {
      await ctx.react('📌');
      return ctx.reply(`📌 *PINTEREST 2*\n\n‣ *Uso:* ${prefix}${ctx.commandName} <búsqueda>\n‣ *Video:* ${prefix}${ctx.commandName} video <búsqueda>`);
    }

    await ctx.react('⏳');
    try {
      if (esVideo) {
        const items = await pinvid(query, 1);
        const it = items[0];
        if (!it) throw new Error('No encontré videos en Pinterest.');
        if (it.streamType === 'hls') {
          const buf = await convertHlsToMp4(it.url);
          await ctx.sock.sendMessage(ctx.chat, {
            video: buf,
            mimetype: 'video/mp4',
            caption: `📌 *Pinterest Video*\n${it.title || ''}`
          }, { quoted: ctx.rawMsg });
        } else {
          await enviarVideoRemoto(ctx, it.url, { caption: `📌 *Pinterest Video*\n${it.title || ''}` });
        }
      } else {
        const items = await pinimg(query, 3);
        for (let i = 0; i < items.length; i++) {
          await enviarImagenRemota(ctx, items[i].url, { caption: i === 0 ? `📌 *Pinterest*\n${items[i].title || ''}` : '' });
        }
      }
      await ctx.react('✅');
    } catch (e) {
      console.error('[pinterest2]', e?.message || e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> ${e?.message || 'No pude buscar en Pinterest.'}`);
    }
  });
