import fs from 'node:fs';
import path from 'node:path';

// Estadisticas de uso por sub-bot: comandos ejecutados y comandos mas usados.
// Contador en memoria con escritura diferida a ZenSessions/subbots/<num>/stats.json.
const BASE_DIR = path.resolve('ZenSessions', 'subbots');
const MAX_COMMANDS = 300;
const MAX_DAYS = 30;
const FLUSH_MS = 10_000;

const statsFile = (numero) => path.join(BASE_DIR, numero, 'stats.json');

const empty = () => ({ totalMessages: 0, totalCommands: 0, commands: {}, days: {}, updatedAt: null });

const cache = new Map();
const dirty = new Set();

const cleanNumber = (value) => String(value || '').replace(/\D/g, '');

const load = (numero) => {
  const clean = cleanNumber(numero);
  if (!clean) return empty();
  if (cache.has(clean)) return cache.get(clean);
  let stats = empty();
  try {
    const raw = JSON.parse(fs.readFileSync(statsFile(clean), 'utf8'));
    stats = {
      totalMessages: Number(raw.totalMessages) || 0,
      totalCommands: Number(raw.totalCommands) || 0,
      commands: raw.commands && typeof raw.commands === 'object' ? raw.commands : {},
      days: raw.days && typeof raw.days === 'object' ? raw.days : {},
      updatedAt: Number(raw.updatedAt) || null
    };
  } catch {}
  cache.set(clean, stats);
  return stats;
};

const dayKey = () => new Date().toISOString().slice(0, 10);

const flush = () => {
  for (const numero of dirty) {
    const stats = cache.get(numero);
    if (!stats) continue;
    try {
      fs.mkdirSync(path.dirname(statsFile(numero)), { recursive: true });
      const tmp = `${statsFile(numero)}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(stats, null, 2), 'utf8');
      fs.renameSync(tmp, statsFile(numero));
      dirty.delete(numero);
    } catch {}
  }
};

let flushTimer = null;
const scheduleFlush = () => {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flush();
  }, FLUSH_MS);
  flushTimer.unref?.();
};

export const recordSubBotMessage = (numero) => {
  const clean = cleanNumber(numero);
  if (!clean) return;
  const stats = load(clean);
  stats.totalMessages += 1;
  stats.updatedAt = Date.now();
  dirty.add(clean);
  scheduleFlush();
};

export const recordSubBotCommand = (numero, name) => {
  const clean = cleanNumber(numero);
  const command = String(name || '').trim().slice(0, 40);
  if (!clean || !command) return;
  const stats = load(clean);
  stats.totalCommands += 1;
  stats.commands[command] = (stats.commands[command] || 0) + 1;
  const day = dayKey();
  stats.days[day] = (stats.days[day] || 0) + 1;
  const keys = Object.keys(stats.commands);
  if (keys.length > MAX_COMMANDS) {
    keys.sort((a, b) => stats.commands[a] - stats.commands[b]);
    for (const key of keys.slice(0, keys.length - MAX_COMMANDS)) delete stats.commands[key];
  }
  const dayKeys = Object.keys(stats.days).sort();
  for (const key of dayKeys.slice(0, dayKeys.length - MAX_DAYS)) delete stats.days[key];
  stats.updatedAt = Date.now();
  dirty.add(clean);
  scheduleFlush();
};

export const getSubBotStats = (numero, topN = 15) => {
  const clean = cleanNumber(numero);
  if (!clean) return null;
  const stats = load(clean);
  const top = Object.entries(stats.commands)
    .sort((a, b) => b[1] - a[1])
    .slice(0, Math.min(Math.max(topN, 1), 50))
    .map(([name, count]) => ({ name, count }));
  const days = Object.entries(stats.days)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-7)
    .map(([date, count]) => ({ date, count }));
  return {
    totalMessages: stats.totalMessages,
    totalCommands: stats.totalCommands,
    trackedCommands: Object.keys(stats.commands).length,
    top,
    days,
    updatedAt: stats.updatedAt
  };
};

export const flushSubBotStats = flush;
