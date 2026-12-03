import { ZenConfig } from '../../zen.config.js';

const SEASONS = {
  halloween: { from: [10, 24], to: [10, 31] },
  navidad: { from: [12, 1], to: [1, 6] }
};

const inRange = (month, day, from, to) => {
  const [fm, fd] = from;
  const [tm, td] = to;
  if (fm > tm) {
    if (month === fm) return day >= fd;
    if (month === tm) return day <= td;
    return month > fm || month < tm;
  }
  if (month !== fm) return false;
  return day >= fd && day <= td;
};

const normalizeOverride = (value) => {
  const key = String(value ?? '').toLowerCase().trim();
  if (!key || ['off', 'none', 'false', '0', 'auto'].includes(key)) return undefined;
  if (SEASONS[key]) return key;
  return undefined;
};

const normalizeForceOff = (value) => {
  const key = String(value ?? '').toLowerCase().trim();
  return ['off', 'none', 'false', '0'].includes(key);
};

export const getSeason = () => {
  if (normalizeForceOff(process.env.ZENBOT_SEASON)) return null;
  const envSeason = normalizeOverride(process.env.ZENBOT_SEASON);
  if (envSeason) return envSeason;
  if (normalizeForceOff(ZenConfig.season)) return null;
  const configSeason = normalizeOverride(ZenConfig.season);
  if (configSeason) return configSeason;
  const now = new Date();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  for (const [id, range] of Object.entries(SEASONS)) {
    if (inRange(month, day, range.from, range.to)) return id;
  }
  return null;
};

export const isSeason = (id) => getSeason() === id;

const TOQUES = {
  navidad: {
    emoji: '❄',
    lineas: [
      '˚₊ ❄ ₊˚',
      '୨୧ ☃ ୨୧',
      '✧ ❄ ˚₊ 🎁 ₊˚ ❄ ✧',
      '₊˚ ☃ ✧ ₊˚',
      '❅ ✧ ❅',
      '✧ ˚₊ ⛄ ˚₊ ✧',
      '୨୧ ─ ❄ ─ ୨୧',
      '₊˚ ☃ 🦌 ☃ ₊˚'
    ]
  },
  halloween: {
    emoji: '🎃',
    lineas: [
      '˚₊ 🎃 ₊˚',
      '🦇 ✧ 🦇',
      '₊˚ 👻 ₊˚',
      '୨୧ 🎃 ୨୧',
      '˚₊ 🕸 ₊˚',
      '✧ 🕷 ✧',
      '☾ ୨୧ 🕯 ୨୧ ☽',
      '₊˚ 🦇 🎃 🦇 ₊˚'
    ]
  }
};

const hashTexto = (texto) => {
  let hash = 0;
  for (let i = 0; i < texto.length; i++) {
    hash = (hash * 31 + texto.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
};

export const toqueTemporada = (clave = '') => {
  const toque = TOQUES[getSeason()];
  if (!toque) return null;
  const firma = String(clave || '').trim().split('\n')[0] || 'zenbot';
  return toque.lineas[hashTexto(firma) % toque.lineas.length];
};

const SIN_TOQUE = new Set(['react', 'audio', 'sticker', 'poll', 'document', 'payment', 'contact']);

export const conToqueTemporada = (contenido) => {
  if (!contenido || typeof contenido !== 'object') return contenido;
  if (Object.keys(contenido).some((clave) => SIN_TOQUE.has(clave))) return contenido;
  for (const campo of ['text', 'caption']) {
    const valor = contenido[campo];
    if (typeof valor !== 'string' || !valor.trim()) continue;
    const linea = toqueTemporada(valor);
    if (!linea || valor.includes(TOQUES[getSeason()].emoji) || valor.includes('```') || valor.length > 1200) continue;
    contenido[campo] = `${valor.replace(/\s+$/, '')}\n\n${linea}`;
  }
  return contenido;
};

const REACCIONES_TEMPORADA = {
  navidad: ['❄', '🎁', '☃', '🎄', '✧'],
  halloween: ['🎃', '🦇', '👻', '🕷', '✧']
};

export const emojiTemporada = (emoji, clave = '') => {
  const pool = REACCIONES_TEMPORADA[getSeason()];
  if (!pool || emoji !== '✨') return emoji;
  return pool[hashTexto(String(clave || '')) % pool.length];
};
