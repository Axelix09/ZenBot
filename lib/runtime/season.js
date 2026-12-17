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

const EMOJI_DECOR_POOL = {
  navidad: {
    tops: [
      '🎄 ❄️ ✨ ¡Feliz Navidad! ✨ ❄️ 🎄',
      '🎅 🎁 ✨ ¡Felices Fiestas! ✨ 🎁 🎅',
      '⛄ ❄️ 🎀 ¡Navidad Mágica! 🎀 ❄️ ⛄',
      '🎄 ⭐ 🎁 ¡Ho Ho Ho! 🎁 ⭐ 🎄',
      '❄️ 🎅 ✨ ¡Feliz Navidad! ✨ 🎅 ❄️'
    ],
    bottoms: [
      '⛄ ❄️ 🎁 ¡Próspero Año Nuevo! 🎁 ❄️ ⛄',
      '🎅 🎄 ✨ ¡Feliz 2027! ✨ 🎄 🎅',
      '❄️ 🎁 ⛄ ¡Felices Fiestas! ⛄ 🎁 ❄️',
      '🎄 ✨ 🎁 ¡Año Nuevo Feliz! 🎁 ✨ 🎄',
      '⛄ 🎁 ❄️ ¡Próspero Año! ❄️ 🎁 ⛄'
    ]
  },
  halloween: {
    tops: [
      '🎃 👻 ✨ ¡Feliz Halloween! ✨ 👻 🎃',
      '🦇 🕷️ 🕯️ ¡Noche de Brujas! 🕯️ 🕷️ 🦇',
      '🎃 🧛 ✨ ¡Dulce o Truco! ✨ 🧛 🎃',
      '👻 🕸️ 🕯️ ¡Halloween Feliz! 🕯️ 🕸️ 👻'
    ],
    bottoms: [
      '🦇 🕸️ 🕯️ ¡Dulce o Truco! 🕯️ 🕸️ 🦇',
      '🎃 👻 ✨ ¡Feliz Halloween! ✨ 👻 🎃',
      '🕷️ 🕯️ 🦇 ¡Noche Terrorífica! 🦇 🕯️ 🕷️',
      '👻 🎃 ✨ ¡Boo! ✨ 🎃 👻'
    ]
  }
};

// Compatibilidad: EMOJI_DECOR sigue existiendo con un valor por defecto
const EMOJI_DECOR = {
  navidad: { top: EMOJI_DECOR_POOL.navidad.tops[0], bottom: EMOJI_DECOR_POOL.navidad.bottoms[0] },
  halloween: { top: EMOJI_DECOR_POOL.halloween.tops[0], bottom: EMOJI_DECOR_POOL.halloween.bottoms[0] }
};

const decorAleatorio = (season) => {
  const pool = EMOJI_DECOR_POOL[season];
  if (!pool) return null;
  const top = pool.tops[Math.floor(Math.random() * pool.tops.length)];
  const coreTop = (top.match(/¡[^!]+!/) || [top])[0];
  const candidatos = pool.bottoms.filter((b) => (b.match(/¡[^!]+!/) || [b])[0] !== coreTop);
  const lista = candidatos.length ? candidatos : pool.bottoms;
  const bottom = lista[Math.floor(Math.random() * lista.length)];
  return { top, bottom };
};

const ALL_DECOR_TOPS = Object.values(EMOJI_DECOR_POOL).flatMap((p) => p.tops);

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

// Solo los mensajes importantes llevan diseño de temporada (marco + adornos).
// El menú y los submenús ya tienen su propio diseño en Menu.js.
const COMANDOS_IMPORTANTES = new Set(['menu', 'help', 'comandos', 'verperfil', 'registro']);

export const decorarTemporada = (texto, clave = '', categoria = '', comando = '') => {
  if (typeof texto !== 'string' || !texto.trim()) return texto;
  const catNorm = normalizeCategoria(categoria);
  const cmdNorm = String(comando ?? '').toLowerCase().trim();
  if (cmdNorm && !COMANDOS_IMPORTANTES.has(cmdNorm)) return texto;

  // Categorias que no se decoran (menu ya tiene su propio estilo, etc.)
  if (['skip', 'none', 'menu', 'off'].includes(catNorm)) return texto;

  // Evitar doble decoracion si el texto ya esta decorado
  const decorTopValues = ALL_DECOR_TOPS;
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
    const sideLines = bodyLines.map((l) => `┃ ${l} ➜`);
    const top = `┏━━「 ${title} 」`;
    const bottom = '┗━━━━━━━━━━━━━━';
    const frame = [top, ...sideLines, bottom].join('\n');
    const season = getSeason();
    const decor = season ? decorAleatorio(season) : null;
    if (!decor) return frame;
    return [decor.top, frame, decor.bottom].join('\n');
  }
  if (isOtros) {
    const sideLines = bodyLines.map((l) => `ᝰ ${l}`);
    const topDecor = `•❈ ꒰ ${title} ꒱ ❈•`;
    const top = `┏━━${topDecor}━━┓`;
    const bottom = '┗━━━•❅•°•❈•°•❅•━━━┛';
    const frame = [top, ...sideLines, bottom].join('\n');
    const season = getSeason();
    const decor = season ? decorAleatorio(season) : null;
    if (!decor) return frame;
    return [decor.top, frame, decor.bottom].join('\n');
  }

  // Mensajes normales: sin diseño navideño (solo los mensajes importantes lo llevan)
  return texto;
};

const SIN_TOQUE = new Set(['react', 'audio', 'sticker', 'poll', 'document', 'payment', 'contact']);

export const conToqueTemporada = (contenido, categoria = '', comando = '') => {
  if (!contenido || typeof contenido !== 'object') return contenido;
  if (Object.keys(contenido).some((clave) => SIN_TOQUE.has(clave))) return contenido;
  for (const campo of ['text', 'caption']) {
    const valor = contenido[campo];
    if (typeof valor !== 'string' || !valor.trim()) continue;
    contenido[campo] = decorarTemporada(valor, valor, categoria, comando);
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
