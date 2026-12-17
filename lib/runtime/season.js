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

const MARCOS = {
  navidad: {
    marca: 'NAVIDAD',
    topes: [
      '🎄 ━━━ ✦ NAVIDAD ✦ ━━━ 🎄',
      '⛄ ━━━ ✦ NAVIDAD ✦ ━━━ ⛄',
      '🎅 ━━━ ✦ NAVIDAD ✦ ━━━ 🎅'
    ],
    pies: [
      '❄️ ━━━ ✦ ⛄ ✦ ━━━ ❄️',
      '🎁 ━━━ ✦ 🎄 ✦ ━━━ 🎁',
      '🎄 ━━━ ✦ ⭐ ✦ ━━━ 🎄'
    ]
  },
  halloween: {
    marca: 'HALLOWEEN',
    topes: [
      '🎃 ━━━ ✦ HALLOWEEN ✦ ━━━ 🎃',
      '👻 ━━━ ✦ HALLOWEEN ✦ ━━━ 👻',
      '🦇 ━━━ ✦ HALLOWEEN ✦ ━━━ 🦇'
    ],
    pies: [
      '🕸️ ━━━ ✦ 🎃 ✦ ━━━ 🕸️',
      '🎃 ━━━ ✦ 👻 ✦ ━━━ 🎃',
      '🦇 ━━━ ✦ 🕯️ ✦ ━━━ 🦇'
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
  const marco = MARCOS[getSeason()];
  if (!marco) return null;
  const firma = String(clave || '').trim().split('\n')[0] || 'zenbot';
  const i = hashTexto(firma) % marco.pies.length;
  return `${marco.topes[i]}\n${marco.pies[i]}`;
};

// Marcos exclusivos pedidos por el usuario (se estiran segun el contenido)
const seasonalFrame = () => {
  const s = getSeason();
  if (s === 'navidad') return { tl: '🎄', tr: '🎄', bl: '❄️', br: '❄️', mid: '🎁', dec: '❄️' };
  if (s === 'halloween') return { tl: '🎃', tr: '🎃', bl: '🦇', br: '🦇', mid: '👻', dec: '🕷' };
  return { tl: '✨', tr: '✨', bl: '✨', br: '✨', mid: '❈', dec: '❅' };
};

const EMOJI_DECOR = {
  navidad: { top: '🎄 ❄️ ✨ ¡Feliz Navidad! ✨ ❄️ 🎄', bottom: '⛄ ❄️ 🎁 ¡Próspero Año Nuevo! 🎁 ❄️ ⛄' },
  halloween: { top: '🎃 👻 ✨ ¡Feliz Halloween! ✨ 👻 🎃', bottom: '🦇 🕸️ 🕯️ ¡Dulce o Truco! 🕯️ 🕸️ 🦇' }
};

const normalizeCategoria = (value) => {
  const key = String(value ?? '').toLowerCase().trim()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const alias = {
    grupos: 'group',
    grupo: 'group',
    busqueda: 'busquedas',
    busquedas: 'busquedas',
    juego: 'juegos',
    descarga: 'descargas',
    subbot: 'jadibot',
    subbots: 'jadibot',
    'sub-bot': 'jadibot',
    'sub-bots': 'jadibot',
    subbots2: 'jadibot',
    economia: 'economia',
    'economia': 'economia',
    perfil: 'registro',
    'perfil': 'registro'
  };
  return alias[key] || key;
};

const CATEGORIAS_OTROS = new Set(['registro', 'jadibot', 'economia', 'juegos', 'group', 'busquedas']);

export const decorarTemporada = (texto, clave = '', categoria = '') => {
  if (typeof texto !== 'string' || !texto.trim()) return texto;
  const catNorm = normalizeCategoria(categoria);

  // Categorias que no se decoran (menu ya tiene su propio estilo, etc.)
  if (['skip', 'none', 'menu', 'off'].includes(catNorm)) return texto;

  // Evitar doble decoracion si el texto ya esta decorado
  const decorTopValues = Object.values(EMOJI_DECOR).map((d) => d.top);
  const frameMarkers = ['┏━━「', '┗━━', '┏━━•', '┗━━━•', ...Object.values(MARCOS).flatMap((m) => m.topes)];
  const allTops = [...decorTopValues, ...frameMarkers];
  const firstLine = texto.split('\n')[0].trim();
  if (allTops.some((t) => firstLine.startsWith(t.trim().slice(0, 4)) || texto.includes(t))) return texto;

  const isDescargas = catNorm === 'descargas';
  const isOtros = CATEGORIAS_OTROS.has(catNorm);

  const rawLines = texto.replace(/\s+$/, '').split('\n');
  // El titulo importante va dentro del marco superior; el resto es el cuerpo.
  let title = '';
  let bodyLines = rawLines;
  if (rawLines.length > 1) {
    title = rawLines[0].trim();
    bodyLines = rawLines.slice(1);
  }

  if (isDescargas) {
    const sideLines = bodyLines.map((l) => `┃ ⚡ ${l} ➜`);
    const topBase = `┏━━「 ${title} 」`;
    const maxLen = Math.max(topBase.length, ...sideLines.map((l) => l.length), 10);
    const top = topBase + '━'.repeat(Math.max(0, maxLen - topBase.length));
    const bottom = '┗' + '━'.repeat(Math.max(10, maxLen - 1));
    const out = [top];
    for (const l of sideLines) out.push(l);
    out.push(bottom);
    return out.join('\n');
  }
  if (isOtros) {
    const sideLines = bodyLines.map((l) => `ᝰ ${l}`);
    const topDecor = `•❈ ꒰ ${title} ꒱ ❈•`;
    const topBase = `┏━━${topDecor}━━┓`;
    const bottomDecor = `•❅•°•❈•°•❅•`;
    const bottomBase = `┗━━━${bottomDecor}━━━┛`;
    const maxLen = Math.max(topBase.length, bottomBase.length, ...sideLines.map((l) => l.length), 10);
    const padTop = Math.max(0, Math.ceil((maxLen - topBase.length) / 2));
    const padBot = Math.max(0, Math.ceil((maxLen - bottomBase.length) / 2));
    const top = `┏${'━'.repeat(2 + padTop)}${topDecor}${'━'.repeat(2 + padTop)}┓`;
    const bottom = `┗${'━'.repeat(3 + padBot)}${bottomDecor}${'━'.repeat(3 + padBot)}┛`;
    const out = [top];
    for (const l of sideLines) out.push(l);
    out.push(bottom);
    return out.join('\n');
  }

  // Mensajes normales: sin marco, solo decoracion de emojis de temporada
  const season = getSeason();
  if (!season) return texto;
  const decor = EMOJI_DECOR[season];
  if (!decor) return texto;
  return [decor.top, texto.replace(/\s+$/, ''), decor.bottom].join('\n');
};

const SIN_TOQUE = new Set(['react', 'audio', 'sticker', 'poll', 'document', 'payment', 'contact']);

export const conToqueTemporada = (contenido, categoria = '') => {
  if (!contenido || typeof contenido !== 'object') return contenido;
  if (Object.keys(contenido).some((clave) => SIN_TOQUE.has(clave))) return contenido;
  for (const campo of ['text', 'caption']) {
    const valor = contenido[campo];
    if (typeof valor !== 'string' || !valor.trim()) continue;
    contenido[campo] = decorarTemporada(valor, valor, categoria);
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
