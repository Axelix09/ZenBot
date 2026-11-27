import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { downloadBuffer } from '../../lib/media/buffer.js';
import { randomMedia } from '../../lib/scraping/nsfw.js';

const VIDEO = /\.(mp4|webm|mov|m4v)(\?|$)/i;
const LIMIT = 40 * 1024 * 1024;

export default new ZenCommand('pene')
  .addAlias('dick', 'penealeatorio', 'randompene')
  .setCooldown(8)
  .setCategory('Nsfw')
  .setNSFW()
  .requireGroup()
  .requireRegistration()
  .onExecute(async (ctx) => {
    const group = await ctx.getGroup();
    if (!group.nsfw) {
      await ctx.react('⛔');
      return ctx.reply(V.nsfw.off());
    }

    await ctx.react('🍆');

    try {
      const url = await randomMedia('dick');
      const buffer = await downloadBuffer(url, {
        limit: LIMIT,
        timeout: 25000,
        headers: { Referer: `${new URL(url).origin}/` }
      });

      const isVideo = VIDEO.test(url);
      await ctx.sock.sendMessage(ctx.chat, isVideo
        ? { video: buffer, gifPlayback: true, caption: '『 🔞 』 *PENE*' }
        : { image: buffer, caption: '『 🔞 』 *PENE*' }, { quoted: ctx.rawMsg });

      await ctx.react('✅');
    } catch (e) {
      console.error('[pene]', e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR*\n\n> No pude procesar la imagen 😖 Probá de nuevo.`);
    }
  });
