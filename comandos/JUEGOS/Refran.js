import fs from 'fs';
import { getMessageBody } from '../../lib/messaging/command-input.js';
import path from 'path';
import { fileURLToPath } from 'url';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const jsonPath = path.join(__dirname, '..', '..', 'lib', 'database', 'json', 'refranes.json');

let data = null;
function loadData() {
  if (data) return data;
  try { data = JSON.parse(fs.readFileSync(jsonPath, 'utf8')); } catch { data = []; }
  return data;
}

const sessions = new Map();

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
    const premio = hits * 20;
    try {
      const user = await session.ctx.getUser();
      user.zencoins = (user.zencoins || 0) + premio;
      await user.save();
    } catch {}
    const lines = [
      `『 🏆 』 *REFRANES — RESULTADO*`,
      `> Jugador: @${session.userId.split('@')[0]}`,
      `> Aciertos: *${hits}/${total}*`,
      `> Premio: +${premio} ${ZenConfig.currencies.zencoins.emoji}`
    ];
    return sock.sendMessage(session.chatId, { text: lines.join('\\n'), mentions: [session.userId] });
  }
  const current = session.items[session.currentIndex];
  const roundNum = session.currentIndex + 1;
  const total = session.items.length;
  const text = [
    `『 📜 』 *REFRANES [${roundNum}/${total}]*`,
    ``,
    `Completá el refrán:`,
    `> ${current.inicio} ______`,
    ``,
    `⏱️ Tenés *20 segundos*.`,
    `Escribí la parte que falta.`
  ].join('\\n');
  session.startedAt = Date.now();
  await sock.sendMessage(session.chatId, { text });
  session.timer = setTimeout(async () => {
    session.results.push({ inicio: current.inicio, fin: current.fin, isCorrect: false });
    session.currentIndex++;
    await nextRound(sock, session);
  }, 20000);
}

export default new ZenCommand('refran')
  .addAlias('refranes', 'completa')
  .setCooldown(3)
  .setCategory('Juegos')
  .setUsage('[rondas] [stop]')
  .onExecute(async (ctx) => {
    const chatId = ctx.chat;
    const [arg1] = ctx.args;
    if (arg1 === 'stop' || arg1 === 'cancelar') {
      const s = sessions.get(chatId);
      if (!s) return ctx.reply(`No hay partida de refranes activa`);
      if (s.timer) clearTimeout(s.timer);
      sessions.delete(chatId);
      await ctx.react('🛑');
      return ctx.reply(`Partida de refranes frenada 🫡`);
    }
    if (sessions.has(chatId)) {
      await ctx.react('⚠️');
      return ctx.reply(`Ya hay una partida activa en este chat 😅`);
    }
    const all = loadData();
    const rondas = Math.min(Math.max(parseInt(arg1) || 5, 3), 8);
    const items = pick(all, rondas);
    const session = {
      chatId,
      userId: ctx.userKey,
      isGroup: ctx.isGroup,
      items,
      currentIndex: 0,
      results: [],
      timer: null,
      startedAt: Date.now(),
      ctx
    };
    sessions.set(chatId, session);
    await ctx.react('📜');
    return nextRound(ctx.sock, session);
  });

export const refranListener = {
  async before(msg, sock, ctx) {
    const session = sessions.get(ctx.chat);
    if (!session) return;
    if (session.isGroup && ctx.userKey !== session.userId) return;
    const body = getMessageBody(msg);
    if (!body || body.startsWith(ZenConfig.prefix)) return;
    const guess = normalize(body);
    const current = session.items[session.currentIndex];
    const valid = normalize(current.fin);
    const isMatch = guess === valid || guess.includes(valid) || valid.includes(guess);
    if (session.timer) clearTimeout(session.timer);
    session.results.push({ inicio: current.inicio, fin: current.fin, isCorrect: isMatch });
    session.currentIndex++;
    await ctx.react(isMatch ? '✅' : '❌');
    await nextRound(sock, session);
  }
};
