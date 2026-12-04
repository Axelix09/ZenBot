import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { marco } from '../../lib/messaging/frames.js';
import { ZenConfig } from '../../zen.config.js';
import { nsfwSearch } from '../../lib/services/lux.js';

function buildListMsg(query, results) {
  const lineas = [];
  results.forEach((v, i) => {
    const extra = [v.views && `👁️ ${v.views}`, v.uploader && `👤 ${v.uploader}`].filter(Boolean).join(' · ');
    lineas.push(`‣ *${i + 1}.* 🎬 ${v.title || 'Sin título'}`);
    lineas.push(`  ⏳ ${v.duration || '-'}${extra ? ` · ${extra}` : ''}`);
    lineas.push(`  🔗 ${v.url}`);
    if (i < results.length - 1) lineas.push('');
  });
  return marco('🔞', `XVIDEOS — ${query.toUpperCase()}`, lineas);
}

export default new ZenCommand('xvideossearch')
  .addAlias('xvsearch')
  .setCooldown(5)
  .setCategory('Nsfw')
  .setNSFW()
  .requireGroup()
  .requireRegistration()
  .setUsage('<búsqueda>')
  .onExecute(async (ctx) => {
    const group = await ctx.getGroup();
    if (!group.nsfw) {
      await ctx.react('⛔');
      return ctx.reply(
        V.nsfw.off()
      );
    }
    
    const queryText = ctx.args.join(' ').trim();
    const prefix = ZenConfig.prefix;
    
    await ctx.react('🔞');
    
    if (!queryText) {
      return ctx.reply(
        `『 🔞 』 *XVIDEOS SEARCH*\n\n` +
        `✦ *Uso:* ${prefix}xvideossearch <búsqueda>\n\n` +
        `> _Ejemplo: ${prefix}xvideossearch amateur_`
      );
    }
    
    await ctx.reply(`『 ⏳ 』 *Buscando en XVideos...*\n\n> Dame un toque que busco`);
    
    try {
      const results = await nsfwSearch('xvideos', queryText);
      
      if (!results.length) {
        await ctx.react('❌');
        return ctx.reply(`『 ❌ 』 *SIN RESULTADOS*\n\n> No encontré nada para _${queryText}_ 😶 Probá con otra búsqueda.`);
      }
      
      const caption = buildListMsg(queryText, results);
      const firstThumb = results[0].thumb || '';
      
      await ctx.react('✅');
      
      if (firstThumb) {
        return ctx.sock.sendMessage(ctx.chat, {
          image: await prepareOutboundMedia(firstThumb),
          caption
        }, { quoted: ctx.rawMsg });
      } else {
        return ctx.sock.sendMessage(ctx.chat, { text: caption }, { quoted: ctx.rawMsg });
      }
      
    } catch (e) {
      console.error('[xvideossearch]', e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR*\n\n> La búsqueda falló 😖 Probá de nuevo.`);
    }
  });