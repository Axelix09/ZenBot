import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { ZenConfig } from '../../zen.config.js';
import { sendAlbum } from '../../lib/messaging/album.js';
import { createRuntimeFiles } from '../../lib/runtime/download-file.js';

import { tiktokSearch } from '../../lib/services/lux.js';

async function fetchTikTokSearch(query) {
  return tiktokSearch(query.trim(), 4);
}

export default new ZenCommand('ttsearch')
  .addAlias('tiktoksearch', 'tts')
  .setCooldown(10)
  .setCategory('Búsquedas')
  .requireRegistration()
  .setUsage('<término>')
  .onExecute(async (ctx) => {
    const user = await ctx.getUser();
    const query = ctx.args.join(' ').trim();
    const prefix = ZenConfig.prefix;

    if (!query) {
      await ctx.react('🔍');
      return ctx.reply(
        `『 🔍 』 *TIKTOK SEARCH*\n\n` +
        `✦ *Uso:* ${prefix}${ctx.commandName} <término>\n` +
        `✦ *Costo:* 1 ${ZenConfig.currencies.kogen.emoji}\n` +
        `> _Ejemplo: ${prefix}${ctx.commandName} sia snowman_`
      );
    }

    if ((user.kogen || 0) < 1) {
      await ctx.react('⚠️');
      return ctx.reply(V.kogen.insufficient('buscar', 1));
    }

    const chatId = ctx.chat;
    await ctx.react('⏳');

    try {
      const items = await fetchTikTokSearch(query);

      const files = createRuntimeFiles();
      try {
        if (items.length === 1) {
          const v = items[0];
          const file = await files.download(v.url, {
            prefix: 'tiktok-search',
            extension: 'mp4',
            headers: { 'User-Agent': UA, 'Referer': 'https://www.tikwm.com/' },
            timeout: 120000,
            minBytes: 1000
          });

          const caption =
            `╔━᳀『 🎵 *TIKTOK RESULTADO* 』═᳀\n` +
            `⌬ 📝 ${v.title.slice(0, 80)}\n` +
            `⌬ 👤 *Autor:* ${v.author}\n` +
            `⌬ ⏱️ *Duración:* ${v.duration}s  ·  👁️ *Vistas:* ${Number(v.plays).toLocaleString('es-AR')}\n╚═━═━═━═━═━═━═━═᳀`;

          await ctx.sock.sendMessage(chatId, {
            video: await prepareOutboundMedia(file),
            caption
          }, { quoted: ctx.rawMsg });

        } else {
          await sendAlbum(ctx, items.map((v, i) => async () => {
            try {
              const isSlide = v.images.length > 0;
              const mediaUrl = isSlide ? v.images[0] : v.url;
              const file = await files.download(mediaUrl, {
                prefix: 'tiktok-search',
                extension: isSlide ? 'jpg' : 'mp4',
                headers: { 'User-Agent': UA, 'Referer': 'https://www.tikwm.com/' },
                timeout: 120000,
                minBytes: 100
              });

              const caption = `🎵 ${(v.title || '').slice(0, 60)}\n👤 ${v.author} · 👁️ ${Number(v.plays).toLocaleString('es-AR')}`;

              return {
                [isSlide ? 'image' : 'video']: await prepareOutboundMedia(file),
                caption: i === 0 ? `╔━᳀『 🎵 *TIKTOK SEARCH: ${query.toUpperCase()}* 』═᳀\n${caption.split('\n').map(l => '⌬ ' + l).join('\n')}\n╚═━═━═━═━═━═━═━═᳀` : caption
              };
            } catch (e) {
              console.error('[TTSearch] Error al enviar elemento:', e.message);
            }
          }));
        }
      } finally {
        await files.cleanup();
      }

      user.kogen = Math.max(0, (user.kogen || 0) - 1);
      await user.save();
      await ctx.react('✅');
      return ctx.reply(V.kogen.used());

    } catch (err) {
      console.error('[TTSearch] Error general:', err.message);
      await ctx.react('❌');
      return ctx.reply(`『 ⚠️ 』 *SIN RESULTADOS*\n\n> No encontré videos en TikTok para *${query}* 😞`);
    }
  });
