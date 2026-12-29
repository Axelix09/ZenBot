import { ZenCommand } from '../../lib/core/factory.js';
import { getMessageBody } from '../../lib/messaging/command-input.js';
import { ZenConfig } from '../../zen.config.js';
const sessions = new Map();
function rand(n){return Math.floor(Math.random()*n)+1;}
export default new ZenCommand('adivina')
  .addAlias('adivinanumero')
  .setCooldown(3)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    const id = ctx.chat + ':' + ctx.userKey;
    if (sessions.has(id)) return ctx.reply('Ya tenés una partida activa.');
    const state = { secret: rand(100), tries: 0, max: 7, chat: ctx.chat, user: ctx.userKey, group: ctx.isGroup, ctx, timer: null };
    state.timer = setTimeout(() => {
      if (sessions.get(id) === state) sessions.delete(id);
    }, 5 * 60 * 1000);
    state.timer.unref?.();
    sessions.set(id, state);
    await ctx.react('🔢');
    return ctx.reply('🔢 Pensé un número del 1 al 100. Tenés 7 intentos. Escribí un número.');
  });
export const adivinaListener = {
  async before(msg, sock, ctx) {
    const id = ctx.chat + ':' + ctx.userKey;
    const s = sessions.get(id);
    if (!s) return;
    if (s.group && ctx.userKey !== s.user) return;
    const body = getMessageBody(msg);
    if (!body || body.startsWith(ZenConfig.prefix)) return;
    const n = parseInt(body.trim());
    if (isNaN(n) || n < 1 || n > 100) return;
    s.tries++;
    if (n === s.secret) {
      clearTimeout(s.timer);
      sessions.delete(id);
      await ctx.react('✅');
      return sock.sendMessage(ctx.chat, { text: `🎉 Acertaste en ${s.tries} intento(s). Era ${s.secret}.` });
    }
    if (s.tries >= s.max) {
      clearTimeout(s.timer);
      sessions.delete(id);
      await ctx.react('❌');
      return sock.sendMessage(ctx.chat, { text: `💀 Se acabaron los intentos. Era ${s.secret}.` });
    }
    await ctx.react(n < s.secret ? '⬆️' : '⬇️');
    return sock.sendMessage(ctx.chat, { text: n < s.secret ? 'Más alto.' : 'Más bajo.' });
  }
};
