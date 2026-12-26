import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const BASE_DIR = path.resolve('ZenSessions', 'admin');
const STATE_FILE = path.join(BASE_DIR, 'state.json');
const MAX_AUDIT = 500;
const MAX_TEXT = 500;

const envInt = (name, fallback, min = 1, max = 10000) => {
  const value = parseInt(process.env[name], 10);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
};

const DEFAULTS = {
  settings: {
    allowNewSubbots: true,
    autoStart: true,
    portalUrl: (process.env.ZENBOT_PORTAL_URL || 'https://luxinfinity.vercel.app/zenbot').trim(),
    pairingTimeoutSeconds: 150,
    welcomeMessage: '',
    reconnectEnabled: true,
    startGapSeconds: 2,
    buttons: 'on'
  },
  limits: {
    maxSubbots: envInt('ZENBOT_MAX_SUBBOTS', 15, 1, 500),
    maxRunning: envInt('ZENBOT_MAX_RUNNING', 10, 1, 500),
    codesPerHour: envInt('ZENBOT_CODES_PER_HOUR', 6, 1, 100),
    codeCooldownSeconds: envInt('ZENBOT_CODE_COOLDOWN', 60, 0, 3600),
    maxRelaunchesPerWindow: envInt('ZENBOT_MAX_RELAUNCHES', 4, 0, 100),
    memoryAlertPercent: envInt('ZENBOT_MEMORY_ALERT', 85, 50, 99),
    oneSubBotPerUser: true
  },
  bots: {},
  audit: []
};

const cleanNumber = (value) => String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');

const clampInt = (value, min, max, fallback) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(number)));
};

const cleanText = (value, max = MAX_TEXT) =>
  String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

const isHttpUrl = (value) => {
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
};

const MAX_SUGGESTIONS = 200;

const normalizeSuggestion = (item) => {
  const message = cleanText(item?.message, 500);
  if (!message) return null;
  return {
    id: String(item.id || crypto.randomUUID()),
    number: cleanNumber(item.number) || null,
    message,
    at: Number(item.at) || Date.now(),
    read: Boolean(item.read)
  };
};

const normalizeBot = (bot = {}) => ({
  number: cleanNumber(bot.number),
  createdAt: Number(bot.createdAt) || null,
  lastConnectionAt: Number(bot.lastConnectionAt) || null,
  lastCodeAt: Number(bot.lastCodeAt) || null,
  lastError: bot.lastError ? cleanText(bot.lastError, 300) : null,
  lastErrorAt: Number(bot.lastErrorAt) || null,
  pausedAt: Number(bot.pausedAt) || null,
  manageToken: /^\d{8,15}\.[A-Za-z0-9_-]{20,}$/.test(bot.manageToken || '') ? bot.manageToken : null,
  source: ['portal', 'whatsapp', 'admin', 'autostart'].includes(bot.source) ? bot.source : 'whatsapp'
});

const load = () => {
  try {
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    const bots = {};
    for (const [number, bot] of Object.entries(raw.bots || {})) {
      const clean = cleanNumber(number);
      if (/^\d{8,15}$/.test(clean)) bots[clean] = normalizeBot({ ...bot, number: clean });
    }
    return {
      settings: { ...DEFAULTS.settings, ...(raw.settings || {}) },
      limits: { ...DEFAULTS.limits, ...(raw.limits || {}) },
      bots,
      audit: Array.isArray(raw.audit) ? raw.audit.slice(-MAX_AUDIT) : [],
      suggestions: (Array.isArray(raw.suggestions) ? raw.suggestions : [])
        .slice(-MAX_SUGGESTIONS)
        .map(normalizeSuggestion)
        .filter(Boolean)
    };
  } catch {
    return { settings: { ...DEFAULTS.settings }, limits: { ...DEFAULTS.limits }, bots: {}, audit: [], suggestions: [] };
  }
};

let state = load();

const persist = () => {
  try {
    fs.mkdirSync(BASE_DIR, { recursive: true });
    const tmp = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, STATE_FILE);
    return true;
  } catch (error) {
    console.error('[admin-store] No se pudo guardar el estado:', error?.message || error);
    return false;
  }
};

export const stateFile = STATE_FILE;
export const adminBaseDir = BASE_DIR;

export const getSettings = () => ({ ...state.settings });
export const getLimits = () => ({ ...state.limits });

export const updateSettings = (patch = {}, actor = 'admin') => {
  const next = { ...state.settings };
  const changes = {};

  if ('allowNewSubbots' in patch) next.allowNewSubbots = Boolean(patch.allowNewSubbots);
  if ('autoStart' in patch) next.autoStart = Boolean(patch.autoStart);
  if ('reconnectEnabled' in patch) next.reconnectEnabled = Boolean(patch.reconnectEnabled);
  if ('portalUrl' in patch) {
    const url = String(patch.portalUrl || '').trim();
    if (!isHttpUrl(url)) throw new Error('El enlace del portal debe ser una URL http(s) válida.');
    next.portalUrl = url.slice(0, 300);
  }
  if ('pairingTimeoutSeconds' in patch) {
    next.pairingTimeoutSeconds = clampInt(patch.pairingTimeoutSeconds, 60, 900, next.pairingTimeoutSeconds);
  }
  if ('startGapSeconds' in patch) {
    next.startGapSeconds = clampInt(patch.startGapSeconds, 0, 60, next.startGapSeconds);
  }
  if ('welcomeMessage' in patch) next.welcomeMessage = cleanText(patch.welcomeMessage, 800);
  if ('buttons' in patch) {
    const botones = String(patch.buttons ?? '').trim().toLowerCase();
    if (!['on', 'off'].includes(botones)) throw new Error('Los botones deben estar en on u off.');
    next.buttons = botones;
  }

  for (const key of Object.keys(next)) {
    if (JSON.stringify(next[key]) !== JSON.stringify(state.settings[key])) changes[key] = next[key];
  }
  if (!Object.keys(changes).length) return { changed: false, settings: getSettings() };

  state.settings = next;
  persist();
  addAudit({ actor, action: 'settings.update', detail: Object.keys(changes).join(', ') });
  return { changed: true, settings: getSettings() };
};

export const updateLimits = (patch = {}, actor = 'admin') => {
  const next = { ...state.limits };
  const changes = {};

  const numeric = {
    maxSubbots: [next.maxSubbots, 1, 500],
    maxRunning: [next.maxRunning, 1, 500],
    codesPerHour: [next.codesPerHour, 1, 100],
    codeCooldownSeconds: [next.codeCooldownSeconds, 0, 3600],
    maxRelaunchesPerWindow: [next.maxRelaunchesPerWindow, 0, 100],
    memoryAlertPercent: [next.memoryAlertPercent, 50, 99]
  };

  for (const [key, [current, min, max]] of Object.entries(numeric)) {
    if (!(key in patch)) continue;
    next[key] = clampInt(patch[key], min, max, current);
  }
  if ('oneSubBotPerUser' in patch) next.oneSubBotPerUser = Boolean(patch.oneSubBotPerUser);

  for (const key of Object.keys(next)) {
    if (next[key] !== state.limits[key]) changes[key] = next[key];
  }
  if (!Object.keys(changes).length) return { changed: false, limits: getLimits() };

  state.settings = next;
  persist();
  addAudit({ actor, action: 'limits.update', detail: Object.keys(changes).join(', ') });
  return { changed: true, limits: getLimits() };
};

export const getBot = (number) => {
  const clean = cleanNumber(number);
  return clean && state.bots[clean] ? { ...state.bots[clean] } : null;
};

export const listBots = () => Object.values(state.bots).map((bot) => ({ ...bot }));

export const ensureManageToken = (number) => {
  const bot = upsertBot(number, {});
  if (!bot) return null;
  if (bot.manageToken) return bot.manageToken;
  const clean = cleanNumber(number);
  const token = `${clean}.${crypto.randomBytes(24).toString('base64url')}`;
  upsertBot(clean, { manageToken: token });
  return token;
};

export const manageTokenMatches = (number, token) => {
  const bot = getBot(number);
  return Boolean(bot?.manageToken) && String(token || '') === bot.manageToken;
};

export const upsertBot = (number, patch = {}) => {
  const clean = cleanNumber(number);
  if (!/^\d{8,15}$/.test(clean)) return null;
  const current = state.bots[clean] || normalizeBot({ number: clean, createdAt: Date.now() });
  state.bots[clean] = normalizeBot({ ...current, ...patch, number: clean });
  persist();
  return { ...state.bots[clean] };
};

export const removeBot = (number) => {
  const clean = cleanNumber(number);
  if (!clean || !state.bots[clean]) return false;
  delete state.bots[clean];
  persist();
  return true;
};

export const addSuggestion = (number, message) => {
  const clean = cleanNumber(number);
  const suggestion = normalizeSuggestion({ number: clean, message });
  if (!suggestion) return null;
  state.suggestions.push(suggestion);
  state.suggestions = state.suggestions.slice(-MAX_SUGGESTIONS);
  persist();
  return suggestion;
};

export const listSuggestions = () => state.suggestions.map((item) => ({ ...item }));

export const markSuggestionsRead = (ids = null) => {
  const target = Array.isArray(ids) && ids.length ? new Set(ids.map(String)) : null;
  let changed = 0;
  for (const item of state.suggestions) {
    if (item.read) continue;
    if (target && !target.has(item.id)) continue;
    item.read = true;
    changed += 1;
  }
  if (changed) persist();
  return changed;
};

export const addAudit = ({ actor = 'admin', action = '', target = null, detail = '' } = {}) => {
  state.audit.push({
    at: Date.now(),
    actor: cleanText(actor, 80) || 'admin',
    action: cleanText(action, 80),
    target: target ? cleanText(target, 40) : null,
    detail: cleanText(detail, 300)
  });
  if (state.audit.length > MAX_AUDIT) state.audit = state.audit.slice(-MAX_AUDIT);
  persist();
  return changed;
};

export const listAudit = (limit = 100) => {
  const size = clampInt(limit, 1, MAX_AUDIT, 100);
  return state.audit.slice(-size).reverse();
};
