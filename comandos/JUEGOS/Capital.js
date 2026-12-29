import fs from 'fs';
import { getMessageBody } from '../../lib/messaging/command-input.js';
import path from 'path';
import { fileURLToPath } from 'url';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const jsonPath = path.join(__dirname, '..', '..', 'lib', 'database', 'json', 'capitales.json');

let data = null;
function loadData() {
  if (data) return data;
  try { data = JSON.parse(fs.readFileSync(jsonPath, 'utf8')); } catch { data = []; }
  return data;
}

const sessions = new Map();
const DIFICULTADES = { facil: { segundos: 15, nombre: 'Fácil' }, medio: { segundos: 12, nombre: 'Medio' }, dificil: { segundos: 9, nombre: 'Difícil' } };

function normalize(t = '') {
  return String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, '').trim();
}

function pick(items, n) {
  const shuffled = [...items].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, n);
}

async function nextRound(sock, session) {
  if (session.timer) clearTimeout(session.timer);
  if (session.currentIndex >= session.items.length) {
    sessions.delete(session.chatId);
    const hits = session.results.filter(r => r.isCorrect).length;
    const total = session.results.length;
    const premio = hits * 25;
    try {
      const user = await (session.ctx).getUser();
      user.zencoins = (user.zencoins || 0) + premio;
      await user.save();
    } catch {}
    const lines = [
      `『 🏆 』 *CAPITALES — RESULTADO*`,
      `> Jugador: @${session.userId.split('@')[0]}`,
      `> Dificultad: ${session.cfg.nombre}`,
      `> Aciertos: *${hits}/${total}*`,
      `> Premio: +${premio} ${ZenConfig.currencies.zencoins.emoji}`
    ];
    return sock.sendMessage(session.chatId, { text: lines.join('\n'), mentions: [session.userId] });
  }
  const current = session.items[session.currentIndex];
  const roundNum = session.currentIndex + 1;
  const total = session.items.length;
  const text = [
    `『 🌍 』 *CAPITALES [${roundNum}/${total}]*`,
    `> Dificultad: ${session.cfg.nombre} (${session.cfg.segundos}s)`,
    ``,
    `País: *${current.pais}*`,
    ``,
    `⏱️ Tenés *${session.cfg.segundos} segundos*.`,
    `Escribí la capital para responder.`
  ].join('\n');
  session.startedAt = Date.now();
  await sock.sendMessage(session.chatId, { text });
  session.timer = setTimeout(async () => {
    session.results.push({ pais: current.pais, capital: current.capital, isCorrect: false, time: `${session.cfg.segundos}.0s (agotado)` });
    session.currentIndex++;
    await nextRound(sock, session);
  }, session.cfg.segundos * 1000);
}

export default new ZenCommand('capital')
  .addAlias('capitales', 'capitalgame')
  .setCooldown(3)
  .setCategory('Juegos')
  .setUsage('[facil|medio|dificil] [rondas] [stop]')
  .onExecute(async (ctx) => {
    const chatId = ctx.chat;
    const [arg1, arg2] = ctx.args;
    const sub = (arg1 || 'medio').toLowerCase();

    if (sub === 'stop' || sub === 'cancelar') {
      const s = sessions.get(chatId);
      if (!s) return ctx.reply(`No hay partida de capitales activa`);
      if (s.timer) clearTimeout(s.timer);
      sessions.delete(chatId);
      await ctx.react('🛑');
      return ctx.reply(`Partida de capitales frenada 🫡`);
    }

    if (sessions.has(chatId)) {
      await ctx.react('⚠️');
      return ctx.reply(`Ya hay una partida activa en este chat 😅 Respondé la capital o usá *.capital stop*.`);
    }

    const all = loadData();
    const diffKey = DIFICULTADES[sub] ? sub : 'medio';
    const cfg = DIFICULTADES[diffKey];
    let pool = all.filter(c => (c.dif || 1) <= (diffKey === 'facil' ? 1 : diffKey === 'medio' ? 2 : 3));
    if (!pool.length) pool = all;
    const rondas = Math.min(Math.max(parseInt(arg2) || 5, 3), 10);
    const items = pick(pool, rondas);

    const session = {
      chatId,
      userId: ctx.userKey,
      isGroup: ctx.isGroup,
      difficulty: diffKey,
      cfg,
      items,
      currentIndex: 0,
      results: [],
      timer: null,
      startedAt: Date.now(),
      ctx
    };
    sessions.set(chatId, session);
    await ctx.react('🌍');
    return nextRound(ctx.sock, session);
  });

export const capitalListener = {
  async before(msg, sock, ctx) {
    if (msg.key?.fromMe) return;
    const session = sessions.get(ctx.chat);
    if (!session) return;
    if (session.lock) return;
    if (session.isGroup && ctx.userKey !== session.userId) return;
    const body = getMessageBody(msg);
    if (!body || body.startsWith(ZenConfig.prefix)) return;
    const guess = normalize(body);
    const current = session.items[session.currentIndex];
    const valid = [current.capital, ...(current.aliases || [])].map(normalize);
    const isMatch = valid.includes(guess);
    if (session.timer) clearTimeout(session.timer);
    const elapsed = ((Date.now() - session.startedAt) / 1000).toFixed(1);
    session.results.push({ pais: current.pais, capital: current.capital, isCorrect: isMatch, time: `${elapsed}s` });
    session.currentIndex++;
    session.lock = true;
    try {
      await ctx.react(isMatch ? '✅' : '❌');
      await nextRound(sock, session);
    } finally {
      session.lock = false;
    }
  }
};
