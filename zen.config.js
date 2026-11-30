import fs from 'fs';
import { join } from 'path';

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
  newsletterJid: '120363403631501323@newsletter',
  newsletterName: 'Canal ZenBot ✦',
  channelUrl: 'https://whatsapp.com/channel/0029Vb6OR9O2v1IvoXO5oT2c',
  
  subbotLimit: 15,

  economy: {
    xpMin: 15,
    xpMax: 30
  },

  nsfwEnabled: true,
  devMode: true,

  currencies: {
    zencoins: { name: 'ZenCoins', emoji: '⌬' },
    kogen: { name: 'Kōgen', emoji: '✦' },
    lux: { name: 'Lux', emoji: '✵' }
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
