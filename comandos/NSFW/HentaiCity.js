import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { ZenConfig } from '../../zen.config.js';
import { downloadBuffer } from '../../lib/media/buffer.js';
import { randomMedia } from '../../lib/scraping/nsfw.js';
import { nhentaiSearch } from '../../lib/services/scrapers.js';

const VIDEO = /\.(mp4|webm|mov|m4v)(\?|$)/i;
const LIMIT = 40 * 1024 * 1024;
const SEP = '─'.repeat(28);

const aleatorio = async (ctx) => {
  await ctx.react('🔞');
  const url = await randomMedia('nekonsfw');
  const buffer = await downloadBuffer(url, {
    limit: LIMIT,
    timeout: 25000,
    headers: { Referer: `${new URL(url).origin}/` }
  });

  await ctx.sock.sendMessage(ctx.chat, VIDEO.test(url)
    ? { video: buffer, gifPlayback: true, caption: '『 🔞 』 *HENTAI ALEATORIO*' }
    : { image: buffer, caption: '『 🔞 』 *HENTAI ALEATORIO*' }, { quoted: ctx.rawMsg });
};

const buscar = async (ctx, query) => {
  const results = await nhentaiSearch(query);
  const list = (Array.isArray(results) ? results : []).map((item) => ({ ...item, url: `https://nhentai.net/g/${item.id}` })).slice(0, 5);
  if (!list.length) throw new Error(`No encontré resultados para "${query}".`);

  let caption = `『 🔞 』 *HENTAI — ${query.toUpperCase()}*\n\n`;
  list.forEach((item, index) => {
    caption += `*${index + 1}.* 📖 ${item.title}\n> 🔗 ${item.url}\n${SEP}\n`;
  });

  await ctx.sock.sendMessage(ctx.chat, { text: caption }, { quoted: ctx.rawMsg });
};

export default new ZenCommand('hentai')
  .addAlias('hentaicity', 'hc', 'hentaivid')
  .setCooldown(7)
  .setCategory('Nsfw')
  .setNSFW()
  .requireGroup()
  .requireRegistration()
  .setUsage('[búsqueda]')
  .onExecute(async (ctx) => {
    const group = await ctx.getGroup();
    if (!group.nsfw) {
      await ctx.react('⛔');
      return ctx.reply(V.nsfw.off());
    }

    const query = ctx.args.join(' ').trim();
    const prefix = ZenConfig.prefix;

    if (!query) {
      await ctx.react('🔞');
      return ctx.reply(
        `『 🔞 』 *HENTAI*\n\n` +
        `✦ *Uso:* ${prefix}hentai <búsqueda>\n` +
        `✦ *Aleatorio:* ${prefix}hentai random\n\n` +
        `> _Ejemplo: ${prefix}hentai random_`
      );
    }

    const isRandom = ['random', 'aleatorio'].includes(query.toLowerCase());

    try {
      if (isRandom) {
        await aleatorio(ctx);
        return ctx.react('✅');
      }

      await buscar(ctx, query);
      return ctx.react('✅');
    } catch (e) {
      console.error('[hentai]', e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR*\n\n> ${e.message || 'No pude procesar la búsqueda 😳 Probá con otro término.'}`);
    }
  });
