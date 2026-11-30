import fs from 'fs';
import { join } from 'path';
import { currentBotNumber } from './lib/runtime/zen-branding.js';
import { getSubBotSettings } from './lib/runtime/subbot-settings.js';

// Resuelve un valor personalizado del sub-bot que esta procesando el mensaje
// actual; si no hay sub-bot o el campo esta vacio, usa el valor global.
const subSettings = () => {
  try {
    const numero = currentBotNumber();
    return numero ? getSubBotSettings(numero) : null;
  } catch {
    return null;
  }
};
const subValue = (value, fallback) =>
  value === undefined || value === null || value === '' ? fallback : value;
const subCurrency = (key, fallback) => {
  const settings = subSettings();
  const custom = settings?.currencies?.[key];
  return {
    name: subValue(custom?.name, fallback.name),
    emoji: subValue(custom?.emoji, fallback.emoji)
  };
};

const GLOBAL_TMP = join(process.cwd(), 'tmp');
fs.mkdirSync(GLOBAL_TMP, { recursive: true });
process.env.TMPDIR = GLOBAL_TMP;
process.env.TEMP = GLOBAL_TMP;
process.env.TMP = GLOBAL_TMP;

export const ZenConfig = {
  prefix: '.',
  botName: 'ZenBot',
  ownerName: 'Axelix09',
  ownerInstagram: 'axelix09',
  ownerNumbers: [], // Configurá acá los números autorizados.
  botPhoneNumber: '', // Vacío para pedir el número al iniciar.
  publicBotMode: true,
  get newsletterJid() { return subValue(subSettings()?.newsletterJid, '120363403631501323@newsletter'); },
  get newsletterName() { return subValue(subSettings()?.channelName, 'Canal ZenBot ✦'); },
  get channelUrl() { return subValue(subSettings()?.channelUrl, 'https://whatsapp.com/channel/0029Vb6OR9O2v1IvoXO5oT2c'); },
  
  subbotLimit: 15,

  economy: {
    xpMin: 15,
    xpMax: 30
  },

  nsfwEnabled: true,
  devMode: true,

  currencies: {
    get zencoins() { return subCurrency('zencoins', { name: 'ZenCoins', emoji: '⌬' }); },
    get kogen() { return subCurrency('kogen', { name: 'Kōgen', emoji: '✦' }); },
    get lux() { return subCurrency('lux', { name: 'Lux', emoji: '✵' }); }
  },

  emojis: {
    success: '✨',
    error: '⚠️',
    loading: '⏳',
    levelUp: '👑',
    lock: '🔒',
    group: '👥',
    private: '💬',
    admin: '🛡️',
    botAdmin: '🤖',
    nsfw: '🔞',
    register: '📜',
    welcome: '✨'
  }
};
// Los valores de zen.config.local.js (si existe) pisan estos por defecto.
// Ese archivo no vive en el repo ni en las actualizaciones: poné ahí tu
// configuración personal (ownerNumbers, botPhoneNumber, etc.).
const LOCAL_CONFIG = join(process.cwd(), 'zen.config.local.js');

const deepMerge = (base, extra) => {
  for (const [key, value] of Object.entries(extra ?? {})) {
    if (value && typeof value === 'object' && !Array.isArray(value) && base[key] && typeof base[key] === 'object' && !Array.isArray(base[key])) {
      deepMerge(base[key], value);
    } else {
      base[key] = value;
    }
  }
  return base;
};

if (fs.existsSync(LOCAL_CONFIG)) {
  try {
    const local = await import(`file://${LOCAL_CONFIG}?t=${Date.now()}`);
    deepMerge(ZenConfig, local.ZenConfig ?? local.default ?? local);
    console.log('[config] Configuración local aplicada desde zen.config.local.js');
  } catch (error) {
    console.warn(`[config] zen.config.local.js tiene errores y se ignora: ${error?.message || error}`);
  }
}
