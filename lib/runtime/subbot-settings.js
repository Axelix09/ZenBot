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

const BOT_SETTINGS_DEFAULTS = Object.freeze({
  prefix: '',
  botName: '',
  menuImage: '',
  mode: 'public',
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
  const merged = { ...BOT_SETTINGS_DEFAULTS };
  if (!clean) return merged;
  try {
    const raw = JSON.parse(fs.readFileSync(SETTINGS_FILE(clean), 'utf8'));
    for (const key of Object.keys(BOT_SETTINGS_DEFAULTS)) {
      if (raw?.[key] !== undefined) merged[key] = raw[key];
    }
  } catch {}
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
    return { ok: true, settings: next };
  } catch (error) {
    return { ok: false, message: `No se pudo guardar: ${error?.message || error}` };
  }
};
