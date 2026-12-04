import fs from 'node:fs';
import path from 'node:path';

const BASE_DIR = path.resolve('ZenSessions', 'subbots');

const cleanNumber = (value) => String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');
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
  buttons: 'off',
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
