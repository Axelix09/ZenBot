import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pino from 'pino';
import { createLauncher, clientProfiles } from '../baileys.js';
import { setupSocket } from '../runtime/socket-setup.js';
import { ZenConfig } from '../../zen.config.js';
import { GroupModel } from '../database/adapter.js';
import { getMessageCommandText } from '../messaging/command-input.js';
import { isMainConnected, liveMainNumber, mainIdentityJids } from '../runtime/utils.js';
import { INSTANCE_MODE, resolveSubBotInstanceMode } from '../runtime/utils.js';
import { getSettings, getLimits, getBot, upsertBot, removeBot, listBots, addAudit } from './admin-store.js';

const BASE_DIR = path.resolve('ZenSessions', 'subbots');
const MIN_FREE_MEMORY_MB = 250;
const DEAD_REASONS = new Set(['loggedOut', 'badSession', 'forbidden', 'multideviceMismatch', 'invalid-phone', 'auth-error']);

fs.mkdirSync(BASE_DIR, { recursive: true });

export const digits = (value) => String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');
const cleanNumber = (value) => digits(value);

const sessionDir = (numero) => path.join(BASE_DIR, numero);
const pausedFile = (numero) => path.join(sessionDir(numero), '.paused');
const removeDir = (numero) => fs.rmSync(sessionDir(numero), { recursive: true, force: true });

const sessionNumbers = () => {
  try {
    return fs.readdirSync(BASE_DIR, { withFileTypes: true })
      .filter((item) => item.isDirectory() && /^\d{8,15}$/.test(item.name))
      .map((item) => item.name);
  } catch {
    return [];
  }
};

const readCreds = (numero) => {
  try {
    const state = JSON.parse(fs.readFileSync(path.join(sessionDir(numero), 'state.json'), 'utf8'));
    if (state?.creds) return state.creds;
  } catch {}
  try {
    return JSON.parse(fs.readFileSync(path.join(sessionDir(numero), 'creds.json'), 'utf8'));
  } catch {
    return null;
  }
};

export const hasSession = (numero) => Boolean(readCreds(numero)?.registered);
export const isPaused = (numero) => fs.existsSync(pausedFile(numero));

/* ─────────────── ajustes ─────────────── */

const anticallFile = (numero) => path.join(BASE_DIR, cleanNumber(numero), '.anticall');

export const isSubBotAnticallEnabled = (numero) => {
  const clean = cleanNumber(numero);
  return Boolean(clean) && fs.existsSync(anticallFile(clean));
};

export const setSubBotAnticall = (numero, enabled) => {
  const clean = cleanNumber(numero);
  if (!clean) return false;
  const file = anticallFile(clean);
  if (enabled) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'true');
  } else {
    fs.rmSync(file, { force: true });
  }
  return true;
};

const SETTINGS_FILE = (numero) => path.join(BASE_DIR, cleanNumber(numero), 'settings.json');

const settingsCache = new Map();
const SETTINGS_CACHE_TTL = 5000;

const CURRENCY_KEYS = ['zencoins', 'kogen', 'lux'];

const BOT_SETTINGS_DEFAULTS = Object.freeze({
  prefix: '',
  botName: '',
  menuImage: '',
  mode: 'public',
  fontStyle: 'modern',
  buttons: 'on',
  newsletterJid: '',
  channelName: '',
  channelUrl: '',
  currencies: Object.freeze(Object.fromEntries(CURRENCY_KEYS.map((key) => [key, Object.freeze({ name: '', emoji: '' })]))),
  disabledCategories: [],
  disabledCommands: [],
  allowedGroups: [],
  blockedGroups: []
});

const cleanList = (value, { maxItems = 200, itemMax = 60, digitsOnly = false } = {}) => {
  if (!Array.isArray(value)) return null;
  const items = [];
  for (const raw of value.slice(0, maxItems)) {
    let item = String(raw ?? '').trim();
    if (digitsOnly) {
      item = item.replace(/\D/g, '');
      if (!/^\d{8,24}$/.test(item)) return null;
    } else {
      item = item.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, itemMax);
    }
    if (item) items.push(item);
  }
  return [...new Set(items)];
};

export const getSubBotSettings = (numero) => {
  const clean = cleanNumber(numero);
  if (!clean) return { ...BOT_SETTINGS_DEFAULTS, currencies: { ...BOT_SETTINGS_DEFAULTS.currencies } };

  const cached = settingsCache.get(clean);
  if (cached && Date.now() - cached.at < SETTINGS_CACHE_TTL) return cached.value;

  const merged = { ...BOT_SETTINGS_DEFAULTS, currencies: {} };
  for (const key of CURRENCY_KEYS) merged.currencies[key] = { ...BOT_SETTINGS_DEFAULTS.currencies[key] };
  try {
    const raw = JSON.parse(fs.readFileSync(SETTINGS_FILE(clean), 'utf8'));
    for (const key of Object.keys(BOT_SETTINGS_DEFAULTS)) {
      if (raw?.[key] === undefined) continue;
      merged[key] = key === 'currencies' ? { ...merged.currencies, ...raw[key] } : raw[key];
    }
  } catch {}

  settingsCache.set(clean, { at: Date.now(), value: merged });
  return merged;
};

export const updateSubBotSettings = (numero, patch = {}) => {
  const clean = cleanNumber(numero);
  if (!clean) return { ok: false, message: 'Número inválido.' };

  const current = getSubBotSettings(clean);
  const next = { ...current };

  if (patch.prefix !== undefined) {
    const prefix = String(patch.prefix ?? '').trim();
    if (prefix && !/^[^\s]{1,4}$/.test(prefix)) {
      return { ok: false, message: 'El prefijo debe tener entre 1 y 4 caracteres sin espacios.' };
    }
    next.prefix = prefix;
  }

  if (patch.botName !== undefined) {
    const name = String(patch.botName ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 40);
    next.botName = name;
  }

  if (patch.menuImage !== undefined) {
    const image = String(patch.menuImage ?? '').trim().slice(0, 400);
    if (image && !/^https?:\/\/\S+$/i.test(image)) {
      return { ok: false, message: 'La imagen del menú debe ser una URL que empiece con http(s).' };
    }
    next.menuImage = image;
  }

  if (patch.mode !== undefined) {
    const mode = String(patch.mode ?? '').trim().toLowerCase();
    if (!['public', 'private'].includes(mode)) {
      return { ok: false, message: 'El modo debe ser public o private.' };
    }
    next.mode = mode;
  }

  if (patch.fontStyle !== undefined) {
    const style = String(patch.fontStyle ?? '').trim().toLowerCase();
    if (!['modern', 'normal'].includes(style)) {
      return { ok: false, message: 'El estilo de letras debe ser modern o normal.' };
    }
    next.fontStyle = style;
  }

  if (patch.buttons !== undefined) {
    const botones = String(patch.buttons ?? '').trim().toLowerCase();
    if (!['on', 'off'].includes(botones)) {
      return { ok: false, message: 'Los botones deben estar en on u off.' };
    }
    next.buttons = botones;
  }

  if (patch.newsletterJid !== undefined) {
    const jid = String(patch.newsletterJid ?? '').trim();
    if (jid && !/^\d{5,30}@newsletter$/.test(jid)) {
      return { ok: false, message: 'El JID del canal debe tener el formato 123456789@newsletter (o vacío para usar el canal oficial).' };
    }
    next.newsletterJid = jid;
  }

  if (patch.channelName !== undefined) {
    const name = String(patch.channelName ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 60);
    next.channelName = name;
  }

  if (patch.channelUrl !== undefined) {
    const url = String(patch.channelUrl ?? '').trim().slice(0, 300);
    if (url && !/^https?:\/\/\S+$/i.test(url)) {
      return { ok: false, message: 'La URL del canal debe empezar con http(s).' };
    }
    next.channelUrl = url;
  }

  if (patch.currencies !== undefined) {
    if (typeof patch.currencies !== 'object' || patch.currencies === null || Array.isArray(patch.currencies)) {
      return { ok: false, message: 'Monedas inválidas.' };
    }
    const currencies = { ...next.currencies };
    for (const key of CURRENCY_KEYS) {
      const patchValue = patch.currencies[key];
      if (patchValue === undefined) continue;
      if (typeof patchValue !== 'object' || patchValue === null) {
        return { ok: false, message: `Moneda inválida: ${key}.` };
      }
      currencies[key] = {
        name: String(patchValue.name ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 24),
        emoji: String(patchValue.emoji ?? '').trim().slice(0, 8)
      };
    }
    next.currencies = currencies;
  }

  for (const key of ['disabledCategories', 'disabledCommands']) {
    if (patch[key] !== undefined) {
      const list = cleanList(patch[key]);
      if (!list) return { ok: false, message: `Lista inválida: ${key}.` };
      next[key] = list;
    }
  }

  for (const key of ['allowedGroups', 'blockedGroups']) {
    if (patch[key] !== undefined) {
      const list = cleanList(patch[key], { maxItems: 100, digitsOnly: true });
      if (!list) return { ok: false, message: `Lista inválida: ${key} (usa números con código de país, uno por línea).` };
      next[key] = list;
    }
  }

  try {
    fs.mkdirSync(path.dirname(SETTINGS_FILE(clean)), { recursive: true });
    const tmp = `${SETTINGS_FILE(clean)}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8');
    fs.renameSync(tmp, SETTINGS_FILE(clean));
    settingsCache.set(clean, { at: Date.now(), value: next });
    return { ok: true, settings: next };
  } catch (error) {
    return { ok: false, message: `No se pudo guardar: ${error?.message || error}` };
  }
};

/* ─────────────── estadísticas ─────────────── */

const MAX_COMMANDS = 300;
const MAX_DAYS = 30;
const FLUSH_MS = 10_000;

const statsFile = (numero) => path.join(BASE_DIR, numero, 'stats.json');

const emptyStats = () => ({ totalMessages: 0, totalCommands: 0, commands: {}, days: {}, updatedAt: null });

const statsCache = new Map();
const dirtyStats = new Set();

const loadStats = (numero) => {
  const clean = cleanNumber(numero);
  if (!clean) return emptyStats();
  if (statsCache.has(clean)) return statsCache.get(clean);
  let stats = emptyStats();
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
  statsCache.set(clean, stats);
  return stats;
};

const dayKey = () => new Date().toISOString().slice(0, 10);

const flush = () => {
  for (const numero of dirtyStats) {
    const stats = statsCache.get(numero);
    if (!stats) continue;
    try {
      fs.mkdirSync(path.dirname(statsFile(numero)), { recursive: true });
      const tmp = `${statsFile(numero)}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(stats, null, 2), 'utf8');
      fs.renameSync(tmp, statsFile(numero));
      dirtyStats.delete(numero);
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
  const stats = loadStats(clean);
  stats.totalMessages += 1;
  stats.updatedAt = Date.now();
  dirtyStats.add(clean);
  scheduleFlush();
};

export const recordSubBotCommand = (numero, name) => {
  const clean = cleanNumber(numero);
  const command = String(name || '').trim().slice(0, 40);
  if (!clean || !command) return;
  const stats = loadStats(clean);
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
  dirtyStats.add(clean);
  scheduleFlush();
};

export const getSubBotStats = (numero, topN = 15) => {
  const clean = cleanNumber(numero);
  if (!clean) return null;
  const stats = loadStats(clean);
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

/* ─────────────── registro de activos ─────────────── */

const active = new Set();

export const registerSubBot = (numero) => active.add(String(numero));
export const unregisterSubBot = (numero) => active.delete(String(numero));
export const activeSubBotNumbers = () => [...active];

/* ─────────────── reglas de quién habla ─────────────── */

export const PRIMARY_COMMANDS = ['setprimary', 'primary', 'primario'];

export const groupSpeaker = ({
  primaryBot,
  main,
  mainOnline = false,
  mainInGroup = false,
  primaryRunning = false,
  fallbackSubBot = null
} = {}) => {
  if (!primaryBot) return null;
  if (primaryBot === main) {
    if (mainOnline && mainInGroup) return main;
    return mainInGroup ? null : (fallbackSubBot || null);
  }
  return primaryRunning ? primaryBot : null;
};

export const botAnswersGroupMessage = (current, speaker) => speaker === null || current === speaker;

export const shouldReplyToPrimaryChange = ({
  isSubBot = false,
  ownNumber = '',
  storedPrimary = '',
  primaryActive = false,
  mainConnected = false,
  main = '',
  mainInGroup = true
} = {}) => {
  if (primaryActive && storedPrimary) {
    if (ownNumber === storedPrimary) return true;
    return Boolean(storedPrimary === main) && !mainInGroup;
  }
  return !isSubBot || !mainConnected || !mainInGroup;
};

/* ─────────────── política por grupo ─────────────── */

const GROUP_CACHE_TTL_MS = 10_000;
const cacheBySocket = new WeakMap();
const groupVersions = new Map();

const PN_JID = /@(s\.whatsapp\.net|c\.us|hosted)(:|$)/i;

export const mainNumber = () => digits(ZenConfig.botPhoneNumber) || liveMainNumber();

const zenPrefixes = () => (Array.isArray(ZenConfig.prefixes)
  ? ZenConfig.prefixes.filter((p) => typeof p === 'string' && p)
  : [ZenConfig.prefix]);

const normalizeJid = (value) => {
  const text = String(value || '').trim();
  if (!text) return '';
  const base = text.includes('@') ? text : `${text}@s.whatsapp.net`;
  return base.replace(/:\d+(?=@)/, '').toLowerCase();
};

const numberFromJid = (sock, value) => {
  if (!value) return '';
  const candidates = [value];
  try { candidates.push(...(sock?.getJidAliases?.(value) || [])); } catch {}
  try { candidates.push(sock?.resolveJid?.(value)); } catch {}
  for (const candidate of candidates) {
    const jid = normalizeJid(candidate);
    if (jid && PN_JID.test(jid)) {
      const numero = digits(jid);
      if (numero) return numero;
    }
  }
  return '';
};

const collectGroupIds = (sock, metadata) => {
  const numbers = new Set();
  const jids = new Set();
  for (const participant of metadata?.participants || []) {
    if (!participant) continue;
    const phone = digits(participant.phoneNumber);
    if (phone) numbers.add(phone);

    for (const raw of [participant.jid, participant.id, participant.lid, participant.phoneNumber].filter(Boolean)) {
      const jid = normalizeJid(raw);
      if (jid) jids.add(jid);
      const numero = numberFromJid(sock, raw);
      if (numero) numbers.add(numero);
      try {
        for (const alias of sock?.getJidAliases?.(raw) || []) {
          const aliasJid = normalizeJid(alias);
          if (aliasJid) jids.add(aliasJid);
        }
      } catch {}
    }
  }
  return { numbers, jids };
};

const getGroupState = async (sock, chat) => {
  let groupCache = cacheBySocket.get(sock);
  if (!groupCache) {
    groupCache = new Map();
    cacheBySocket.set(sock, groupCache);
  }

  const version = groupVersions.get(chat) || 0;
  const cached = groupCache.get(chat);
  if (cached && cached.expiresAt > Date.now() && cached.version === version) return cached;

  try {
    const [metadata, group] = await Promise.all([
      sock.groupMetadata(chat),
      GroupModel.findOne({ id: chat })
    ]);
    const { numbers, jids } = collectGroupIds(sock, metadata);
    const state = {
      numbers,
      jids,
      primaryBot: digits(group?.primaryBot) || null,
      version,
      expiresAt: Date.now() + GROUP_CACHE_TTL_MS
    };
    groupCache.set(chat, state);
    return state;
  } catch (error) {
    if (process.env.DEBUG) console.debug('[subbot-policy] No se pudo consultar el estado del grupo:', error?.message || error);
    return { numbers: new Set(), jids: new Set(), primaryBot: null, version, expiresAt: Date.now() + 1000 };
  }
};

export const isPrimaryControlMessage = (sock, msg) => {
  try {
    const body = getMessageCommandText(sock.parseMessage(msg));
    if (typeof body !== 'string' || !body) return false;
    const prefijo = zenPrefixes().find((p) => body.startsWith(p));
    if (!prefijo) return false;
    const command = body.trim().slice(prefijo.length).split(/\s+/)[0].toLowerCase();
    return PRIMARY_COMMANDS.includes(command);
  } catch {
    return false;
  }
};

const pickSubBot = (state, running) => {
  if (!running.length) return null;
  const inGroup = running.filter((numero) => state.numbers.has(numero));
  const pool = inGroup.length ? inGroup : running;
  return [...pool].sort((a, b) => Number(a) - Number(b))[0] || null;
};

export const isMainInGroup = async (sock, chat) => {
  if (!chat) return false;
  const main = mainNumber();
  if (!main) return false;
  const state = await getGroupState(sock, chat);
  return state.numbers.has(main)
    || mainIdentityJids().some((jid) => state.jids.has(normalizeJid(jid)));
};

export const shouldIgnoreBotMessage = async (sock, chat, { allowMainVoice = false } = {}) => {
  if (!chat?.endsWith('@g.us')) return false;
  if (!sock?.isSubBot && allowMainVoice) return false;

  const state = await getGroupState(sock, chat);
  const main = mainNumber();
  const current = sock.isSubBot ? digits(sock.subbotNumber) : main;
  const running = activeSubBotNumbers();

  const speaker = groupSpeaker({
    primaryBot: state.primaryBot,
    main,
    mainOnline: Boolean(main) && isMainConnected(),
    mainInGroup: state.numbers.has(main)
      || mainIdentityJids().some((jid) => state.jids.has(normalizeJid(jid))),
    primaryRunning: Boolean(state.primaryBot) && running.includes(state.primaryBot),
    fallbackSubBot: state.primaryBot === main ? pickSubBot(state, running) : null
  });

  return speaker !== null && current !== speaker;
};

export const shouldSubBotIgnoreGroupMessage = shouldIgnoreBotMessage;

export const invalidateSubBotGroupPolicy = (sock, chat) => {
  if (!chat) return;
  groupVersions.set(chat, (groupVersions.get(chat) || 0) + 1);
  if (sock) cacheBySocket.get(sock)?.delete(chat);
};

export const invalidateAllSubBotGroupPolicies = (chat) => {
  if (!chat) return;
  groupVersions.set(chat, (groupVersions.get(chat) || 0) + 1);
};

export const normalizeBotNumber = digits;
export const configuredMainNumber = mainNumber;

/* ─────────────── datos del bot ─────────────── */

export const requesterNumber = (ctx) => {
  const sender = ctx?.sender;
  if (!sender) return '';
  const candidates = [sender];
  try { candidates.push(...(ctx.sock?.getJidAliases?.(sender) || [])); } catch {}
  try { candidates.push(ctx.sock?.resolveJid?.(sender)); } catch {}
  for (const candidate of candidates) {
    if (String(candidate || '').endsWith('@s.whatsapp.net')) return digits(candidate);
  }
  return '';
};
export const isMainOwner = (number) => ZenConfig.ownerNumbers.some((owner) => digits(owner) === number);
export const getLimit = () => Math.max(1, getLimits().maxSubbots);
export const getRunningLimit = () => Math.min(getLimit(), Math.max(1, getLimits().maxRunning));
export const pendingPairingMs = () => Math.max(60, getSettings().pairingTimeoutSeconds) * 1000;
export const isSubBotOpen = (numero) => Boolean(entries.get(String(numero))?.sock?.isOpen);

const readParent = (numero) => {
  try {
    const owner = digits(fs.readFileSync(path.join(sessionDir(numero), '.parent'), 'utf8').trim());
    return /^\d{8,15}$/.test(owner) && owner !== digits(numero) ? owner : null;
  } catch {
    return null;
  }
};

const writeParent = (numero, owner) => {
  const clean = digits(owner);
  if (!/^\d{8,15}$/.test(clean) || clean === digits(numero)) return;
  try {
    fs.mkdirSync(sessionDir(numero), { recursive: true });
    fs.writeFileSync(path.join(sessionDir(numero), '.parent'), clean);
  } catch {}
};

export const subBotParent = (numero) => readParent(numero);

export const listOwnedSubBots = (owner) => {
  const clean = digits(owner);
  if (!clean) return [];
  return sessionNumbers()
    .filter((numero) => numero !== clean && readParent(numero) === clean && (hasSession(numero) || isRunning(numero)))
    .map((numero) => ({ numero, running: isRunning(numero), paused: !isRunning(numero) && hasSession(numero) }));
};

export const ownsSubBot = (owner, numero) => Boolean(digits(owner)) && subBotParent(numero) === digits(owner);

export const canManageSubBot = (ctx, numero) => {
  const target = digits(numero);
  if (!target) return false;
  const sender = requesterNumber(ctx);
  if (isMainOwner(sender)) return true;
  const self = ctx.sock?.isSubBot ? digits(ctx.sock.subbotNumber) : '';
  if (!self || sender !== self) return false;
  return target === self || ownsSubBot(self, target);
};

export const listSubBotGroups = async (numero) => {
  const sock = entries.get(String(numero))?.sock;
  if (!sock?.isOpen || typeof sock.groupFetchAllParticipating !== 'function') return null;
  try {
    const groups = await sock.groupFetchAllParticipating();
    return Object.values(groups || {})
      .map((group) => ({
        id: digits(group.id),
        subject: String(group.subject || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 60) || 'Sin nombre',
        participants: Array.isArray(group.participants) ? group.participants.length : 0
      }))
      .sort((a, b) => a.subject.localeCompare(b.subject));
  } catch {
    return null;
  }
};

/* ─────────────── instancias en ejecución ─────────────── */

const entries = new Map();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const isRunning = (numero) => entries.has(numero);
export const listRunning = () => [...entries.keys()];
export const countRunning = () => entries.size;

const hasEnoughMemory = () => (os.freemem() / (1024 * 1024)) >= MIN_FREE_MEMORY_MB;

const notify = (entry, name, ...args) => {
  Promise.resolve()
    .then(() => entry.hooks[name]?.(...args))
    .catch(() => {});
};

const clearPairingTimer = (entry) => {
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = null;
};

const sendWelcome = async (entry) => {
  try {
    const custom = getSettings().welcomeMessage;
    await entry.sock.sendMessage(`${entry.numero}@s.whatsapp.net`, {
      text: custom || `『 ✅ 』 *SUB-BOT ACTIVO*\n\n> Tu sesión se inició bien.\n> Tu número ahora funciona como *${ZenConfig.botName}*\n> Usá *${ZenConfig.prefix}menu* para ver los comandos.`
    });
  } catch {}
};

const expire = async (entry) => {
  if (entries.get(entry.numero) !== entry || !entry.fresh) return;
  entries.delete(entry.numero);
  unregisterSubBot(entry.numero);
  await entry.launcher.stop().catch(() => {});
  removeDir(entry.numero);
  notify(entry, 'onExpire');
};

const handleOpen = (entry) => {
  clearPairingTimer(entry);
  upsertBot(entry.numero, { lastConnectionAt: Date.now(), lastError: null, pausedAt: null });
  if (entry.fresh) {
    entry.fresh = false;
    console.log(`[subbots] Vinculado +${entry.numero}`);
    sendWelcome(entry);
  }
  if (!entry.announced) {
    entry.announced = true;
    notify(entry, 'onOpen');
  }
};

const handleFatal = (entry, { reason }) => {
  clearPairingTimer(entry);
  if (entries.get(entry.numero) === entry) entries.delete(entry.numero);
  unregisterSubBot(entry.numero);

  if (DEAD_REASONS.has(reason) || !hasSession(entry.numero)) {
    removeDir(entry.numero);
    console.warn(`[subbots] Sesión eliminada +${entry.numero} (${reason})`);
    upsertBot(entry.numero, { lastError: `sesión cerrada: ${reason}`, lastErrorAt: Date.now() });
    notify(entry, 'onClosed', reason);
    return;
  }

  upsertBot(entry.numero, { lastError: `conexión detenida: ${reason}`, lastErrorAt: Date.now() });
  console.warn(`[subbots] +${entry.numero} detenido (${reason}); la sesión queda guardada`);
};

export const startSubBot = (numero, hooks = {}, options = {}) => {
  if (entries.has(numero)) return entries.get(numero);

  if (entries.size >= getRunningLimit()) {
    console.warn(`[subbots] Límite de ${getRunningLimit()} instancias alcanzado. Rechazando +${numero}`);
    return null;
  }

  if (!hasEnoughMemory()) {
    console.warn(`[subbots] Memoria RAM insuficiente para iniciar +${numero}`);
    return null;
  }

  const instanceMode = resolveSubBotInstanceMode({
    instanceMode: options.instanceMode,
    source: options.source ?? getBot(numero)?.source
  });
  const source = options.source ?? (instanceMode === INSTANCE_MODE.MANAGED_SUBBOT ? 'portal' : 'local');
  const fresh = !hasSession(numero);
  fs.mkdirSync(sessionDir(numero), { recursive: true });
  fs.rmSync(pausedFile(numero), { force: true });
  upsertBot(numero, { source });

  if (options.parent && fresh && !readParent(numero)) writeParent(numero, options.parent);

  const entry = { numero, hooks, launcher: null, sock: null, timer: null, fresh, announced: false };

  entry.launcher = createLauncher({
    session: sessionDir(numero),
    phoneNumber: numero,
    signals: false,
    exit: false,
    printCode: false,
    autoReset: false,
    logger: pino({ level: 'silent' }),
    browser: clientProfiles.ubuntu('Chrome'),
    syncFullHistory: false,
    markOnlineOnConnect: false,
    queryTimeoutMs: 20000,
    setup: (sock) => {
      sock.isSubBot = true;
      sock.subbotNumber = numero;
      entry.sock = sock;
      return setupSocket(sock, { allowFromMe: true, instanceMode });
    },
    on: {
      'pairing-code': (code, formatted) => {
        if (!entry.timer) entry.timer = setTimeout(() => void expire(entry), pendingPairingMs());
        notify(entry, 'onCode', formatted);
      },
      open: () => handleOpen(entry),
      fatal: (info) => handleFatal(entry, info),
      issue: ({ type, name, code, error }) => {
        if (process.env.DEBUG) console.warn(`[subbots:${numero}:${type}] ${name || code || error?.message || ''}`);
      }
    }
  });

  entries.set(numero, entry);
  registerSubBot(numero);
  entry.launcher.start().catch(() => {});
  return entry;
};

export const pauseSubBot = async (numero) => {
  const entry = entries.get(numero);
  entries.delete(numero);
  unregisterSubBot(numero);
  if (fs.existsSync(sessionDir(numero))) fs.writeFileSync(pausedFile(numero), 'true');
  if (!entry) return;
  clearPairingTimer(entry);
  await entry.launcher.stop().catch(() => {});
};

export const pauseAllSubBots = async () => {
  const numeros = [...entries.keys()];
  for (const numero of numeros) await pauseSubBot(numero);
  return numeros.length;
};

export const deleteSubBot = async (numero) => {
  const entry = entries.get(numero);
  entries.delete(numero);
  unregisterSubBot(numero);
  if (entry) {
    clearPairingTimer(entry);
    await entry.launcher.logout().catch(() => {});
  }
  removeDir(numero);
};

export const autoStartSubBots = async () => {
  const settings = getSettings();
  const names = sessionNumbers();

  for (const numero of names) {
    if (!hasSession(numero) && !isPaused(numero)) removeDir(numero);
  }

  if (!settings.autoStart) {
    console.log('[subbots] Inicio automático desactivado desde el panel; no se levantan instancias.');
    return;
  }

  const eligible = names.filter((numero) => hasSession(numero) && !isPaused(numero)).slice(0, getRunningLimit());
  if (!eligible.length) return;

  console.log(`[subbots] Iniciando ${eligible.length} sub-bot(s)...`);
  for (const numero of eligible) {
    if (!hasEnoughMemory()) {
      console.warn('[subbots] Abortando inicio de subbots restantes por falta de memoria RAM.');
      break;
    }
    startSubBot(numero);
    await sleep(Math.max(0, settings.startGapSeconds) * 1000);
  }
};

/* ─────────────── gestor de instancias ─────────────── */

const HOUR_MS = 60 * 60 * 1000;

const pending = new Map();
const codeHistory = new Map();

const recent = (list) => list.filter((time) => Date.now() - time < HOUR_MS);

const statusOf = (number) => {
  if (pending.has(number)) return 'pairing';
  if (isRunning(number)) return isSubBotOpen(number) ? 'connected' : 'starting';
  if (isPaused(number)) return 'paused';
  if (hasSession(number)) return 'stored';
  return 'none';
};

const describe = (number) => {
  const meta = getBot(number) || {};
  return {
    number,
    status: statusOf(number),
    running: isRunning(number),
    connected: isRunning(number) && isSubBotOpen(number),
    paused: isPaused(number),
    hasSession: hasSession(number),
    createdAt: meta.createdAt || null,
    lastConnectionAt: meta.lastConnectionAt || null,
    lastCodeAt: meta.lastCodeAt || null,
    lastError: meta.lastError || null,
    lastErrorAt: meta.lastErrorAt || null,
    pausedAt: meta.pausedAt || null,
    source: meta.source || null
  };
};

export const getInstance = (rawNumber) => {
  const number = cleanNumber(rawNumber);
  if (!/^\d{8,15}$/.test(number)) return null;
  return describe(number);
};

export const getStatus = (rawNumber) => {
  const instance = getInstance(rawNumber);
  if (!instance) return null;
  return {
    number: instance.number,
    status: instance.status,
    hasSession: instance.hasSession,
    connected: instance.connected,
    lastConnectionAt: instance.lastConnectionAt,
    lastError: instance.status === 'none' ? null : instance.lastError
  };
};

export const listInstances = ({ q = '', status = '' } = {}) => {
  const numbers = new Set([...sessionNumbers(), ...listBots().map((bot) => bot.number), ...listRunning()]);
  let instances = [...numbers].filter(Boolean).map(describe);

  const term = String(q || '').replace(/\D/g, '');
  if (term) instances = instances.filter((item) => item.number.includes(term));
  if (status) instances = instances.filter((item) => item.status === status);

  return instances.sort((a, b) => (b.lastConnectionAt || b.createdAt || 0) - (a.lastConnectionAt || a.createdAt || 0));
};

export const requestPairing = async (rawNumber, { actor = 'portal', source = 'portal' } = {}) => {
  const number = cleanNumber(rawNumber);

  if (!/^\d{8,15}$/.test(number)) {
    return { ok: false, code: 'invalid_number', message: 'Ingresá el número con código de país, sin + ni espacios.' };
  }

  const settings = getSettings();
  const limits = getLimits();

  if (!settings.allowNewSubbots) {
    return { ok: false, code: 'disabled', message: 'La creación de nuevos sub-bots está desactivada por el momento.' };
  }

  if (hasSession(number)) {
    const meta = getBot(number);
    upsertBot(number, { source, ...(meta?.createdAt ? {} : { createdAt: Date.now() }) });

    if (isRunning(number)) {
      return {
        ok: true,
        status: isSubBotOpen(number) ? 'connected' : 'starting',
        number,
        message: 'Este número ya tiene un sub-bot vinculado.'
      };
    }

    const started = startSubBot(number, {}, {
      instanceMode: source === 'portal' ? INSTANCE_MODE.MANAGED_SUBBOT : INSTANCE_MODE.STANDALONE,
      source
    });
    if (!started) {
      return { ok: false, code: 'unavailable', message: 'El servidor no tiene recursos disponibles para reanudar tu sub-bot.' };
    }
    addAudit({ actor, action: 'subbot.resume', target: number, detail: 'reanudado desde el portal' });
    return {
      ok: true,
      status: 'starting',
      number,
      message: 'Tu sub-bot estaba pausado: lo estamos reanudando con la sesión guardada.'
    };
  }

  if (pending.has(number)) return pending.get(number);

  const history = recent(codeHistory.get(number) || []);
  codeHistory.set(number, history);
  if (history.length >= limits.codesPerHour) {
    return { ok: false, code: 'rate_limited', message: 'Pediste demasiados códigos en la última hora. Probá más tarde.' };
  }

  const meta = getBot(number);
  const cooldownMs = limits.codeCooldownSeconds * 1000;
  if (meta?.lastCodeAt && Date.now() - meta.lastCodeAt < cooldownMs) {
    const wait = Math.ceil((cooldownMs - (Date.now() - meta.lastCodeAt)) / 1000);
    return { ok: false, code: 'cooldown', message: `Esperá ${wait} segundo(s) antes de pedir otro código.` };
  }

  if (countRunning() >= Math.min(getLimit(), limits.maxRunning)) {
    return { ok: false, code: 'capacity', message: 'El servidor alcanzó su límite de instancias activas. Probá más tarde.' };
  }

  const task = new Promise((resolve) => {
    let settled = false;
    let timer = null;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      pending.delete(number);
      resolve(result);
    };

    timer = setTimeout(() => {
      finish({
        ok: false,
        code: 'expired',
        status: 'expired',
        message: 'El código expiró sin vincularse. Solicitá uno nuevo.'
      });
    }, (settings.pairingTimeoutSeconds + 10) * 1000);
    timer.unref?.();

    const entry = startSubBot(number, {
      onCode: (formatted) => {
        codeHistory.set(number, [...recent(codeHistory.get(number) || []), Date.now()]);
        upsertBot(number, { lastCodeAt: Date.now(), lastError: null, source, createdAt: meta?.createdAt || Date.now() });
        addAudit({ actor, action: 'subbot.pairing-requested', target: number, detail: 'código entregado al portal' });
        finish({
          ok: true,
          status: 'code',
          number,
          code: formatted,
          expiresAt: Date.now() + settings.pairingTimeoutSeconds * 1000,
          message: 'Abrí WhatsApp > Dispositivos vinculados > Vincular con número de teléfono.'
        });
      },
      onOpen: () => {
        upsertBot(number, { lastConnectionAt: Date.now(), lastError: null, pausedAt: null, source });
        finish({ ok: true, status: 'connected', number, message: 'El sub-bot quedó vinculado y ya está en línea.' });
      },
      onExpire: () => finish({
        ok: false,
        code: 'expired',
        status: 'expired',
        message: 'El código expiró sin vincularse. Solicitá uno nuevo.'
      }),
      onClosed: (reason) => {
        upsertBot(number, { lastError: `sesión cerrada: ${reason}`, lastErrorAt: Date.now() });
        finish({
          ok: false,
          code: 'session_error',
          status: 'error',
          message: 'WhatsApp rechazó la vinculación. Solicitá un código nuevo.'
        });
      }
    }, {
      instanceMode: source === 'portal' ? INSTANCE_MODE.MANAGED_SUBBOT : INSTANCE_MODE.STANDALONE,
      source
    });

    if (!entry) {
      finish({
        ok: false,
        code: 'unavailable',
        status: 'unavailable',
        message: 'El servidor no tiene recursos para iniciar otra instancia. Probá más tarde.'
      });
      return;
    }

    upsertBot(number, { source, ...(meta?.createdAt ? {} : { createdAt: Date.now() }) });
  });

  pending.set(number, task);
  return task;
};

export const isPairingPending = (rawNumber) => pending.has(cleanNumber(rawNumber));

const requireInstance = (rawNumber) => {
  const number = cleanNumber(rawNumber);
  if (!/^\d{8,15}$/.test(number)) throw Object.assign(new Error('Número inválido.'), { code: 'invalid_number' });
  return number;
};

export const pauseInstance = async (rawNumber, actor = 'admin') => {
  const number = requireInstance(rawNumber);
  if (!isRunning(number) && !isPaused(number)) {
    return { ok: false, code: 'not_found', message: 'Ese sub-bot no está activo.' };
  }
  await pauseSubBot(number);
  upsertBot(number, { pausedAt: Date.now() });
  addAudit({ actor, action: 'subbot.pause', target: number });
  return { ok: true, instance: describe(number) };
};

export const resumeInstance = async (rawNumber, actor = 'admin') => {
  const number = requireInstance(rawNumber);
  if (!hasSession(number)) {
    return { ok: false, code: 'no_session', message: 'No hay una sesión guardada; hace falta vincular de nuevo.' };
  }
  if (isRunning(number)) return { ok: true, instance: describe(number) };
  if (countRunning() >= Math.min(getLimit(), getLimits().maxRunning)) {
    return { ok: false, code: 'capacity', message: 'Se alcanzó el límite de instancias activas.' };
  }
  const started = startSubBot(number, {});
  if (!started) {
    return { ok: false, code: 'unavailable', message: 'No se pudo iniciar la instancia (memoria o límite).' };
  }
  upsertBot(number, { pausedAt: null });
  addAudit({ actor, action: 'subbot.resume', target: number });
  return { ok: true, instance: describe(number) };
};

export const restartInstance = async (rawNumber, actor = 'admin') => {
  const number = requireInstance(rawNumber);
  if (isRunning(number)) await pauseSubBot(number);
  upsertBot(number, { pausedAt: null });
  const result = await resumeInstance(number, actor);
  if (result.ok) addAudit({ actor, action: 'subbot.restart', target: number });
  return result;
};

export const removeInstance = async (rawNumber, actor = 'admin') => {
  const number = requireInstance(rawNumber);
  await deleteSubBot(number);
  removeBot(number);
  addAudit({ actor, action: 'subbot.delete', target: number });
  return { ok: true };
};

export const resetSession = async (rawNumber, actor = 'admin') => {
  const number = requireInstance(rawNumber);
  await deleteSubBot(number);
  upsertBot(number, { lastError: null, lastErrorAt: null, pausedAt: null, lastCodeAt: null });
  addAudit({ actor, action: 'session.reset', target: number });
  return { ok: true, instance: describe(number) };
};

export const pauseAll = async (actor = 'admin') => {
  const numbers = listRunning();
  for (const number of numbers) await pauseSubBot(number).catch(() => {});
  addAudit({ actor, action: 'subbot.pause-all', detail: `${numbers.length} instancia(s)` });
  return { ok: true, paused: numbers.length };
};

export const systemStatus = () => {
  const instances = listInstances();
  const totalMemory = os.totalmem();
  const freeMemory = os.freemem();
  const usedPercent = Math.round(((totalMemory - freeMemory) / totalMemory) * 100);
  const limits = getLimits();

  return {
    uptimeSeconds: Math.round(process.uptime()),
    node: process.version,
    memory: {
      totalBytes: totalMemory,
      freeBytes: freeMemory,
      usedPercent,
      processRssBytes: process.memoryUsage().rss,
      alertPercent: limits.memoryAlertPercent,
      alert: usedPercent >= limits.memoryAlertPercent
    },
    cpu: {
      cores: os.cpus().length,
      loadAverage: os.loadavg().map((value) => Math.round(value * 100) / 100)
    },
    counts: {
      registered: instances.length,
      running: instances.filter((item) => item.running).length,
      connected: instances.filter((item) => item.connected).length,
      paused: instances.filter((item) => item.paused).length,
      pairing: instances.filter((item) => item.status === 'pairing').length,
      withErrors: instances.filter((item) => item.lastError).length
    },
    limits
  };
};

export const recentErrors = (limit = 20) =>
  listInstances()
    .filter((item) => item.lastError)
    .sort((a, b) => (b.lastErrorAt || 0) - (a.lastErrorAt || 0))
    .slice(0, limit)
    .map((item) => ({ number: item.number, error: item.lastError, at: item.lastErrorAt, status: item.status }));
