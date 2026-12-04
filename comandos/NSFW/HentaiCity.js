import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { marco } from '../../lib/messaging/frames.js';
import { ZenConfig } from '../../zen.config.js';
import { downloadBuffer } from '../../lib/media/buffer.js';
import { randomMedia } from '../../lib/scraping/nsfw.js';
import { lux } from '../../lib/services/lux.js';

const COST = 2;
const VIDEO = /\.(mp4|webm|mov|m4v)(\?|$)/i;
const LIMIT = 40 * 1024 * 1024;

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
  const results = await lux('/api/nsfw/nhentai/search', { query });
  const list = (Array.isArray(results) ? results : []).slice(0, 5);
  if (!list.length) throw new Error(`No encontré resultados para "${query}".`);

  const caption = marco('🔞', `HENTAI — ${query.toUpperCase()}`,
    list.flatMap((item, index) => [
      `‣ *${index + 1}.* 📖 ${item.title}`,
      `  🔗 ${item.url}`,
      ...(index < list.length - 1 ? [''] : [])
    ]));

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

    const user = await ctx.getUser();
    const query = ctx.args.join(' ').trim();
    const prefix = ZenConfig.prefix;

    if (!query) {
      await ctx.react('🔞');
      return ctx.reply(
        `『 🔞 』 *HENTAI*\n\n` +
        `✦ *Uso:* ${prefix}hentai <búsqueda>\n` +
        `✦ *Aleatorio:* ${prefix}hentai random\n` +
        `✦ *Costo:* ${COST} ${ZenConfig.currencies.kogen.emoji} (solo aleatorio)\n\n` +
        `> _Ejemplo: ${prefix}hentai random_`
      );
    }

    const isRandom = ['random', 'aleatorio'].includes(query.toLowerCase());

    if (isRandom && user.kogen < COST) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *${ZenConfig.currencies.kogen.name.toUpperCase()} INSUFICIENTE*\n\n` +
        `> Necesitás *${COST} ${ZenConfig.currencies.kogen.name}* para descargar 🫣\n` +
        `> Usá *${prefix}kbuy <cantidad>* o *${prefix}kbuy all*.`
      );
    }

    try {
      if (isRandom) {
        await aleatorio(ctx);
        user.kogen -= COST;
        await user.save();
        await ctx.react('✅');
        return ctx.reply(V.kogen.charged(COST));
      }

      await buscar(ctx, query);
      return ctx.react('✅');
    } catch (e) {
      console.error('[hentai]', e);
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR*\n\n> ${e.message || 'No pude procesar la búsqueda 😳 Probá con otro término.'}`);
    }
  });
