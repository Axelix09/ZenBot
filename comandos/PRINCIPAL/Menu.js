import axios from 'axios';
import { ZenCommand } from '../../lib/core/factory.js';
import { PermissionLevel } from '../../lib/core/permissions.js';
import { Soul } from '../../soul.js';
import { ZenConfig } from '../../zen.config.js';
import { STREAK_ACTIVATION_DAYS } from '../../lib/database/userCore.js';
import { getEngineName } from '../../lib/database/db.js';
import { getMenuQuoted } from '../../lib/messaging/fakeQuoted.js';
import { getSubBotSettings } from '../../lib/services/subbots.js';
import { getSeason } from '../../lib/runtime/season.js';
import { fuenteTitulo } from '../../lib/messaging/text.js';

const READ_MORE = String.fromCharCode(8206).repeat(4000);

const previewMenu = () => ({
  url: ZenConfig.channelUrl,
  title: `${ZenConfig.botName} ✦`,
  body: 'POWERED BY | Axelix09'
});

const enviarMenu = async (ctx, { text, buttons = [], leerMas = false, minimalFallback = false, quoted, image, messageParamsJson }) => {
  const menuImage = image ?? (await pickMenuImage(ctx));
  try {
    return await ctx.sock.sendButtons(ctx.chat, {
      text,
      image: menuImage,
      buttons,
      leerMas,
      minimalFallback,
      quoted,
      preview: previewMenu(),
      ...(messageParamsJson ? { messageParamsJson } : {})
    });
  } catch {
    return ctx.reply(text);
  }
};

const DEAD_TTL_MS = 10 * 60 * 1000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX = 8;
const FETCH_TIMEOUT_MS = 8000;
const MAX_BYTES = 8 * 1024 * 1024;
const BATCH_SIZE = 3;
const dead = new Map();
const cache = new Map();

const isImageBuffer = (buf) => {
  if (!buf || buf.length < 512) return false;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return true;
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return true;
  return false;
};

const shuffle = (list) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const readCache = (url) => {
  const hit = cache.get(url);
  if (!hit) return null;
  if (hit.expires < Date.now()) {
    cache.delete(url);
    return null;
  }
  return hit.buffer;
};

const writeCache = (url, buffer) => {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(url, { buffer, expires: Date.now() + CACHE_TTL_MS });
};

const isDead = (url) => {
  const until = dead.get(url);
  if (!until) return false;
  if (until < Date.now()) {
    dead.delete(url);
    return false;
  }
  return true;
};

async function loadImage(url) {
  const cached = readCache(url);
  if (cached) return { url, buffer: cached };
  try {
    const { data } = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: FETCH_TIMEOUT_MS,
      maxContentLength: MAX_BYTES,
      maxRedirects: 5
    });
    const buffer = Buffer.from(data);
    if (!isImageBuffer(buffer)) throw new Error('no es una imagen válida');
    writeCache(url, buffer);
    return { url, buffer };
  } catch (error) {
    dead.set(url, Date.now() + DEAD_TTL_MS);
    throw error;
  }
}

async function pickWorkingImage(urls = []) {
  const candidates = shuffle(urls.filter((url) => typeof url === 'string' && url));
  let pool = candidates.filter((url) => !isDead(url));
  if (!pool.length) {
    dead.clear();
    pool = candidates;
  }

  for (let i = 0; i < pool.length; i += BATCH_SIZE) {
    const batch = pool.slice(i, i + BATCH_SIZE);
    try {
      const winner = await Promise.any(batch.map(loadImage));
      return winner.buffer;
    } catch {}
  }
  return undefined;
}

const pickMenuImage = async (ctx) => {
  const number = ctx?.sock?.subbotNumber;
  if (number) {
    const { menuImage } = getSubBotSettings(number);
    if (menuImage) {
      try {
        const { buffer } = await loadImage(menuImage);
        return buffer;
      } catch {}
    }
  }
  return pickWorkingImage(IMAGENES_TEMPORADA[getSeason()] || IMAGENES);
};

const IMAGENES = [
  'https://i.ibb.co/ZzDLjShT/6-Pdo7j-Jq-fond-decran-Gojo-Sotaru-49.jpg',
  'https://i.ibb.co/gstbvMx/wp11845569.jpg',
  'https://i.ibb.co/TB83V4cy/thumbbig-1334857.jpg',
  'https://i.ibb.co/VWS1C2Jj/gojo-satoru-holding-his-face-iyrluirbzvncz77a.jpg',
  'https://i.ibb.co/whMxn3nF/Rty-Ri9-Rc-fond-decran-Gojo-Sotaru-63.jpg',
  'https://i.ibb.co/fdbrgzL0/15227.png',
  'https://i.ibb.co/k2SG88q1/8x-Ot-Gb6d-fond-decran-Gojo-Sotaru-10.jpg',
  'https://i.ibb.co/yBM2Wtpb/blue-pantone-gojo-satoru-h0033v4edcsam2oh.jpg',
  'https://i.ibb.co/mC7YVhFB/wp12768651.png',
  'https://i.ibb.co/Tqt5zJH4/i5r8-Yxs-X-fond-decran-Gojo-Sotaru-86.jpg',
  'https://i.ibb.co/7tBQ76xm/8atm-A40e-fond-decran-Gojo-Sotaru-61.jpg',
  'https://i.ibb.co/3H4LG6M/J89n-Ccx9-fond-decran-Gojo-Sotaru-60.jpg',
  'https://i.ibb.co/cKVSfbhm/9r0c-T9-TF-fond-decran-Gojo-Sotaru-36.jpg',
  'https://i.ibb.co/PvvRJ4Mz/RUAC325575-CQ7-ABKCXBSKR3-Q5-Q.jpg',
  'https://i.ibb.co/5D2Jb6G/170112-anime-gojo-satoru-satoru-gojo-jujutsu-kaisen-arte-animado-x750.jpg',
  'https://i.ibb.co/0pjjK2Bn/IMG-20260512-WA0010.jpg',
  'https://i.ibb.co/V052PRsB/IMG-20260512-WA0005.jpg',
  'https://i.ibb.co/v6KG7n4X/IMG-20260512-WA0001.jpg',
  'https://i.ibb.co/zhcv1W2Q/IMG-20260512-WA0004.jpg',
  'https://i.ibb.co/hFVLh9f1/IMG-20260512-WA0003.jpg'
];

const IMAGENES_TEMPORADA = {
  navidad: [
    'https://wallpapers.com/images/hd/anime-christmas-santa-girl-i7ts0j13zw128bxm.jpg',
    'https://wallpapers.com/images/hd/anime-girl-santa-hat-instagram-pfp-delgqlcrsqdz2bzp.jpg',
    'https://wallpapers.com/images/featured/anime-girl-christmas-ywjr4u6puvrkz31a.jpg',
    'https://wallpapers.com/images/featured/anime-christmas-3djdam8xtbh4r6uq.jpg',
    'https://wallpapers.com/images/hd/christmas-pfp-cute-anime-girl-ib59dk8gl542fejs.jpg',
    'https://wallpapers.com/images/hd/anime-christmas-santa-manga-girl-tqo3jac15g01x8l4.jpg',
    'https://wallpapers.com/images/hd/nami-de-one-piece-com-chapeu-de-papai-noel-30x0zvshg0u7j0qy.jpg',
    'https://wallpapers.com/images/hd/anime-santa-girl-christmas-pfp-ffi5q99ef61gslwa.jpg',
    'https://wallpapers.com/images/hd/anime-christmas-k-on-santa-girls-x0efbk18po19crch.jpg',
    'https://wallpapers.com/images/hd/anime-girl-christmas-characters-with-santa-8hnels65ssxgb3c0.jpg',
    'https://wallpapers.com/images/featured/anime-christmas-background-63ac096zi2eyv8z5.jpg',
    'https://images7.alphacoders.com/105/thumb-1920-1050919.png',
    'https://wallpapers.com/images/featured/anime-christmas-vxvhzug95jypzch0.jpg',
    'https://wallpapers.com/images/high/christmas-anime-pfp-of-white-haired-girl-9mezoxi6320f2fbn.jpg',
    'https://wallpapers.com/images/hd/anime-christmas-pictures-i4d2dtny8fkr9smc.jpg',
    'https://wallpapers.com/images/hd/anime-christmas-pictures-p6gz9x2x39qv8fpo.jpg',
    'https://wallpapers.com/images/hd/anime-christmas-pictures-3lvn7t3qb0qhqbkl.jpg',
    'https://wallpapers.com/images/featured/anime-christmas-pictures-7bn3a57ikt06ubbo.jpg',
    'https://wallpapers.com/images/featured/christmas-anime-boys-226sktc1wll82p7w.jpg'
  ],
  halloween: [
    'https://wallpapers.com/images/hd/halloween-witch-girl-anime-art-g3t3e73naptues80.jpg',
    'https://wallpapers.com/images/hd/anime-halloween-3a3dj2nsizm84ud7.jpg',
    'https://wallpapers.com/images/hd/halloween-anime-girl-4mvkf2o2uzkjt7tb.jpg',
    'https://wallpapers.com/images/hd/halloween-anime-girl-j22cdzt0v2rp9gr0.jpg',
    'https://wallpapers.com/images/hd/anime-witch-girl-halloween-pfp-ndx48jxozmkkysqr.jpg',
    'https://wallpapers.com/images/hd/halloween-anime-girl-htzx2ejix1w6afoj.jpg',
    'https://wallpapers.com/images/hd/halloween-anime-girl-ze7ec3sjdre6gpuv.jpg',
    'https://wallpapers.com/images/hd/halloween-witch-anime-characterwith-pumpkin-nweedo53h6414lkb.jpg',
    'https://wallpapers.com/images/hd/anime-halloween-60gi2hagfh3k4mbr.jpg',
    'https://wallpapers.com/images/hd/anime-halloween-dtl649dtmwvl5srq.jpg',
    'https://wallpapers.com/images/hd/anime-halloween-gel1eushi6hyelhd.jpg',
    'https://wallpapers.com/images/hd/anime-halloween-zv4go21y37c5zw0f.jpg',
    'https://wallpapers.com/images/hd/anime-halloween-if8vas07uipt1em8.jpg'
  ]
};

const ADORNOS_TEMPORADA = {
  navidad: {
    marca: '🎄 ━━━ ✦ NAVIDAD ✦ ━━━ 🎄',
    pie: '❄️ ━━━ ✦ ⛄ ✦ ━━━ ❄️',
    titulo: '🎄 ZENBOT • MENÚ NAVIDEÑO 🎄',
    subtitulo: '> Lista general de comandos activos · 🎁 Especial de Navidad',
    separador: '🎁 ━━━ ✦ 🎄 ✦ ━━━ 🎁',
    inicio: '┌──── 🎄 ✦ ────',
    fin: '└──── ✦ ❄️ ────',
    item: (cmd) => `▢ ❄️ ${cmd}`,
    etiqueta: (nombre, cantidad) => `▢ き⃟*🎄 ${nombre}*⃟ き  [${cantidad}]`,
    saludo: '🎅 ¡Feliz Navidad! 🎄',
    volver: '🎄 Regresar al menú',
    canal: '🎁 Canal oficial',
    seccion: '🎄 Seleccionar categoría',
    menuCategorias: '🎄 Menú categorías',
    abrirCompleto: '🎁 Abrir menú completo',
    descripcion: (cantidad) => `🎁 ${cantidad} comandos disponibles`,
    listTitle: '🎄 Categorías',
    buttonTitle: '🎄 Abrir menú'
  },
  halloween: {
    marca: '🎃 ━━━ ✦ HALLOWEEN ✦ ━━━ 🎃',
    pie: '🕸️ ━━━ ✦ 👻 ✦ ━━━ 🕸️',
    titulo: '🎃 ZENBOT • MENÚ DE HALLOWEEN 🎃',
    subtitulo: '> Lista general de comandos activos · 👻 Especial de Halloween',
    separador: '🕸️ ━━━ ✦ 🎃 ✦ ━━━ 🕸️',
    inicio: '┌──── 🎃 ✦ ────',
    fin: '└──── ✦ 🕸️ ────',
    item: (cmd) => `▢ 🕸️ ${cmd}`,
    etiqueta: (nombre, cantidad) => `▢ き⃟*🎃 ${nombre}*⃟ き  [${cantidad}]`,
    saludo: '👻 ¡Feliz Halloween! 🎃',
    volver: '🎃 Regresar al menú',
    canal: '🕸️ Canal oficial',
    seccion: '🎃 Seleccionar categoría',
    menuCategorias: '🎃 Menú categorías',
    abrirCompleto: '🕸️ Abrir menú completo',
    descripcion: (cantidad) => `🕸️ ${cantidad} comandos disponibles`,
    listTitle: '🎃 Categorías',
    buttonTitle: '🎄 Abrir menú',
  }
};

const CATEGORIA_INFO = {
  rpg:          { nombre: '⚔️ RPG Y AVENTURA', emoji: '⚔️' },
  eco:          { nombre: '💰 ECONOMÍA', emoji: '💰' },
  granja:       { nombre: '🌾 GRANJA / CULTIVOS', emoji: '🌾' },
  juegos:       { nombre: '🎮 MINIJUEGOS', emoji: '🎮' },
  ia:           { nombre: '🤖 INTELIGENCIA ARTIFICIAL', emoji: '🤖' },
  tools:        { nombre: '🔧 HERRAMIENTAS', emoji: '🔧' },
  anime:        { nombre: '🎌 ANIME / OTAKU', emoji: '🎌' },
  imagenes:     { nombre: '🖼️ IMÁGENES', emoji: '🖼️' },
  descargas:    { nombre: '📥 DESCARGAS', emoji: '📥' },
  busquedas:    { nombre: '🔍 BÚSQUEDAS', emoji: '🔍' },
  convertidores:{ nombre: '🔄 CONVERTIDORES', emoji: '🔄' },
  social:       { nombre: '❤️ SOCIAL Y CITAS', emoji: '❤️' },
  group:        { nombre: '👥 GESTIÓN DE GRUPOS', emoji: '👥' },
  registro:     { nombre: '👤 REGISTRO', emoji: '👤' },
  info:         { nombre: 'ℹ️ INFORMACIÓN', emoji: 'ℹ️' },
  owner:        { nombre: '👑 OWNER / DUEÑO', emoji: '👑' },
  nsfw:         { nombre: '🔞 CONTENIDO +18', emoji: '🔞' },
  jadibot:      { nombre: '🤖 SUB-BOTS', emoji: '🤖' },
  otros:        { nombre: '📦 OTROS COMANDOS', emoji: '📦' }
};

const getGreetingText = () => {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'BUENOS DÍAS';
  if (hour >= 12 && hour < 20) return 'BUENAS TARDES';
  return 'BUENAS NOCHES';
};

const formatUptime = () => {
  const seconds = process.uptime();
  const d = Math.floor(seconds / (3600 * 24));
  const h = Math.floor((seconds % (3600 * 24)) / 3600);
  const m = Math.floor((seconds % 3600) / 60);

  const parts = [];
  if (d > 0) parts.push(`${d}d`);
  parts.push(`${h}h`);
  parts.push(`${m}m`);

  return parts.join(' ');
};

const normalizeCategory = (catName) => {
  const normalized = (catName || '').toLowerCase().trim()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  if (CATEGORIA_INFO[normalized]) return normalized;

  const manualMap = {
    'general': 'info',
    'informacion': 'info',
    'info': 'info',
    'economia': 'eco',
    'eco': 'eco',
    'perfil': 'registro',
    'registro': 'registro',
    'social': 'social',
    'citas': 'social',
    'owner': 'owner',
    'dev': 'owner',
    'group': 'group',
    'grupos': 'group',
    'juegos': 'juegos',
    'games': 'juegos',
    'rpg': 'rpg',
    'aventura': 'rpg',
    'caza': 'rpg',
    'mineria': 'rpg',
    'pesca': 'rpg',
    'granja': 'granja',
    'descargas': 'descargas',
    'download': 'descargas',
    'tools': 'tools',
    'herramientas': 'tools',
    'ia': 'ia',
    'ai': 'ia',
    'anime': 'anime',
    'nsfw': 'nsfw'
  };

  return manualMap[normalized] || 'otros';
};

const LEYENDA = '> [D] solo owner · [R] pide registro';

const commandTags = (cmd) => {
  const tags = [];
  if (cmd.permissionLevel === PermissionLevel.OWNER) tags.push('D');
  if (cmd.needsRegistration) tags.push('R');
  return tags.length ? ` [${tags.join(' · ')}]` : '';
};

const formatCommandLine = (prefix, cmd) => {
  const usage = cmd.usage ? ` ${cmd.usage}` : '';
  return `${prefix}${cmd.name}${usage}${commandTags(cmd)}`;
};

function getCategoriesMap(groupDb) {
  const categories = {};
  Soul.commands.forEach((cmd) => {
    if (cmd.hidden) return;

    const key = normalizeCategory(cmd.categoryName);
    if (groupDb?.disabledCategories?.includes(key)) return;
    if (groupDb?.disabledCmds?.includes(cmd.name)) return;

    if (!categories[key]) {
      categories[key] = [];
    }

    if (cmd.name === 'reaccion' && cmd.aliases?.length) {
      cmd.aliases.forEach(alias => {
        if (groupDb?.disabledCmds?.includes(alias)) return;
        categories[key].push({ name: alias, usage: cmd.usage });
      });
    } else {
      categories[key].push(cmd);
    }
  });
  return categories;
}

function getCategoryList() {
  const categories = getCategoriesMap(null);
  return Object.keys(categories).sort();
}

async function getFullMenuText(ctx) {
  const user = await ctx.getUser();
  const groupDb = await ctx.getGroup();
  const dbEngine = getEngineName();
  const categories = getCategoriesMap(groupDb);
  const totalCmds = Object.values(categories).reduce((acc, cmds) => acc + cmds.length, 0);
  const uptime = formatUptime();
  const senderNum = ctx.sender.split('@')[0].replace(/\D/g, '');
  const greetingText = getGreetingText();

  const adorno = ADORNOS_TEMPORADA[getSeason()];
  const linea = adorno?.separador || '❁˖⁺‧₊˚❁˚₊‧⁺˖˖⁺‧₊˚❁˚₊‧⁺˖˖⁺‧₊˚❁˚₊‧⁺˖❁';
  const nextLevelXP = (user.level || 1) * 150;
  const streak = user.streak || 0;

  const sc = (value) => String(value || '').toLowerCase().replace(/[a-záéíóúüñ]/g, (c) => ({
    a:'ᴀ',b:'ʙ',c:'ᴄ',d:'ᴅ',e:'ᴇ',f:'ꜰ',g:'ɢ',h:'ʜ',i:'ɪ',j:'ᴊ',k:'ᴋ',l:'ʟ',m:'ᴍ',n:'ɴ',o:'ᴏ',p:'ᴘ',q:'ǫ',r:'ʀ',s:'s',t:'ᴛ',u:'ᴜ',v:'ᴠ',w:'ᴡ',x:'x',y:'ʏ',z:'ᴢ',
    á:'á',é:'é',í:'ɪ́',ó:'ᴏ',ú:'ᴜ',ü:'ᴜ',ñ:'ɴ'
  }[c] || c));

  const lines = [
    `🎄 ━━━ ✦ ɴᴀᴠɪᴅᴀᴅ ✦ ━━━ 🎄`,
    `˚₊‧꒰ @${senderNum} 🌱 ꒱ ‧₊˚`,
    `ᓚ₍⑅^..^₎ ${sc(greetingText)} ♡`,
    `❄️ ¡ғᴇʟɪᴢ ɴᴀᴠɪᴅᴀᴅ! ❄️`,
    ``,
    `—͟͞͞ ✮❭❱ ${sc('usuario')}`,
    `☾₊ ⊹ ${sc('nivel')} ${user.level || 1}`,
    `☾₊ ⊹ 🌱 ${sc(user.role || 'Iniciado V')}`,
    `☾₊ ⊹ ${user.xp || 0}/${nextLevelXP} ${sc('xp')}`,
    `☾₊ ⊹ ${streak} ᴅɪ́ᴀs`,
    ``,
    `—͟͞͞ ✮❭❱ ${sc('sistema')}`,
    `☾₊ ⊹ ${totalCmds} ${sc('comandos')}`,
    `☾₊ ⊹ ${sc(dbEngine)}`,
    `☾₊ ⊹ ${sc(uptime)}`,
    ``,
    `˚₊‧꒰ა 🎁 ᴍᴇʀʀʏ ᴄʜʀɪsᴛᴍᴀs ໒꒱‧₊˚`
  ];

  return lines.join('\n');
}

async function getCompleteCommandsText(ctx) {
  const user = await ctx.getUser();
  const groupDb = await ctx.getGroup();
  const categories = getCategoriesMap(groupDb);
  const prefix = ZenConfig.prefix;
  const adorno = ADORNOS_TEMPORADA[getSeason()];

  const lines = [
    ...(adorno ? [adorno.marca] : []),
    `*sᴀʟᴜᴅᴏs, ${ctx.rawMsg?.pushName || user.name || 'Usuario'}*`,
    adorno ? `▢ き⃟*${adorno.titulo}*⃟ き` : `▢ き⃟*𝐙𝐄𝐍𝐁𝐎𝐓 • 𝐌𝐄𝐍𝐔́ 𝐂𝐎𝐌𝐏𝐋𝐄𝐓𝐎*⃟ き`,
    adorno?.subtitulo || `> Lista general de comandos activos`,
    LEYENDA,
    READ_MORE,
    ``
  ];

  const catKeys = Object.keys(categories).sort();
  catKeys.forEach((key) => {
    const info = CATEGORIA_INFO[key] || { nombre: key.toUpperCase(), emoji: '📦' };
    const cmdCount = categories[key].length;
    lines.push(adorno ? adorno.etiqueta(info.nombre, cmdCount) : `▢ き⃟*${info.nombre}*⃟ き  [${cmdCount}]`);
    lines.push(adorno?.inicio || `┌────── ☆ ──────`);
    categories[key].forEach((cmd) => {
      const commandLine = formatCommandLine(prefix, cmd);
      lines.push(adorno ? adorno.item(commandLine) : `▢ ⌁ ${commandLine}`);
    });
    lines.push(adorno?.fin || `└───────────── ☆`);
    lines.push(``);
  });

  if (adorno) lines.push(adorno.pie);

  return lines.join('\n');
}

async function drawCategoryMenu(ctx, key) {
  const groupDb = await ctx.getGroup();
  if (groupDb?.disabledCategories?.includes(key)) return;

  const info = CATEGORIA_INFO[key] || { nombre: key.toUpperCase(), emoji: '📦' };
  const adorno = ADORNOS_TEMPORADA[getSeason()];
  await ctx.react(info.emoji);

  const categories = getCategoriesMap(groupDb);
  const cmds = categories[key];

  if (!cmds || !cmds.length) {
    return ctx.reply(`⚠️ Uy, no hay comandos registrados en *${info.nombre}* 🥲`);
  }

  const prefix = ZenConfig.prefix;
  const user = await ctx.getUser();
  const pushName = ctx.rawMsg.pushName || user.name || 'Usuario';
  const menuQuoted = getMenuQuoted(ctx.sender, pushName);

  const lines = [
    ...(adorno ? [adorno.marca] : []),
    `*sᴀʟᴜᴅᴏs, ${pushName}*`,
    adorno ? adorno.etiqueta(info.nombre, cmds.length) : `▢ き⃟*${info.nombre}*⃟ き  [${cmds.length}]`,
    LEYENDA,
    READ_MORE,
    ``,
    adorno?.inicio || `┌────── ☆ ──────`,
    ...cmds.map((cmd) => {
      const commandLine = formatCommandLine(prefix, cmd);
      return adorno ? adorno.item(commandLine) : `▢ ⌁ ${commandLine}`;
    }),
    adorno?.fin || `└───────────── ☆`,
    ``,
    ...(adorno ? [adorno.pie] : [])
  ];

  const menuText = lines.join('\n');
  const randomImage = await pickMenuImage(ctx);

  await enviarMenu(ctx, {
    text: menuText,
    minimalFallback: true,
    quoted: menuQuoted,
    image: randomImage,
    buttons: [
      {
        type: 'quick_reply',
        text: adorno?.volver || 'Regresar al menú',
        id: `${prefix}menu`
      },
      {
        type: 'cta_url',
        text: adorno?.canal || 'Canal oficial',
        url: ZenConfig.channelUrl
      }
    ]
  });
}

async function sendMenuWithPicker(ctx) {
  const prefix = ZenConfig.prefix;
  const groupDb = await ctx.getGroup();
  const categories = getCategoriesMap(groupDb);
  const user = await ctx.getUser();
  const pushName = ctx.rawMsg.pushName || user.name || 'Usuario';
  const menuQuoted = getMenuQuoted(ctx.sender, pushName);
  const fullMenuText = await getFullMenuText(ctx);
  const adorno = ADORNOS_TEMPORADA[getSeason()];

  const categoryRows = Object.keys(categories)
    .filter((key) => categories[key].length > 0 && !groupDb?.disabledCategories?.includes(key))
    .sort()
    .map((key) => {
      const info = CATEGORIA_INFO[key] || { nombre: key.toUpperCase(), emoji: '📦' };
      const cmdCount = categories[key].length;
      return {
        id: `${prefix}menu ${key}`,
        title: fuenteTitulo(info.nombre),
        description: adorno ? adorno.descripcion(cmdCount) : `${cmdCount} comandos disponibles`
      };
    });

  const buttons = [
    {
      type: 'single_select',
      title: adorno?.menuCategorias || 'Menú categorías',
      sections: [
        {
          title: adorno?.seccion || 'Seleccionar categoría',
          rows: categoryRows
        }
      ]
    },
    {
      type: 'quick_reply',
      text: adorno?.abrirCompleto || 'Abrir menú completo',
      id: `${prefix}menu all`
    },
    {
      type: 'cta_url',
      text: adorno?.canal || 'Canal oficial',
      url: ZenConfig.channelUrl
    }
  ];

  const messageParamsJson = JSON.stringify({
    bottom_sheet: {
      in_thread_buttons_limit: 0,
      list_title: adorno?.listTitle || 'Categorías',
      button_title: adorno?.buttonTitle || 'Abrir menú'
    }
  });

  const randomImage = await pickMenuImage(ctx);

  await enviarMenu(ctx, {
    text: fullMenuText,
    quoted: menuQuoted,
    buttons,
    messageParamsJson,
    leerMas: true,
    image: randomImage
  });
}

export default new ZenCommand('menu')
  .addAlias('help', 'comandos')
  .setCooldown(3)
  .setCategory('General')
  .onExecute(async (ctx) => {
    await ctx.react('✨');

    const [sub] = ctx.args;
    let key = sub?.toLowerCase();

    if (key && /^\d{1,2}$/.test(key)) {
      const groupDb = await ctx.getGroup();
      const categories = getCategoriesMap(groupDb);
      const visibles = Object.keys(categories)
        .filter((k) => categories[k].length > 0 && !groupDb?.disabledCategories?.includes(k))
        .sort();
      const elegida = visibles[Number(key) - 1];
      if (!elegida) {
        return ctx.reply(`⚠️ Ese número no corresponde a ninguna categoría. Probá con un número del 1 al ${visibles.length}.`);
      }
      key = elegida;
    }

    if (!key) {
      return sendMenuWithPicker(ctx);
    }

    if (key === 'all' || key === 'completo' || key === 'full') {
      const user = await ctx.getUser();
      const pushName = ctx.rawMsg.pushName || user.name || 'Usuario';
      const menuQuoted = getMenuQuoted(ctx.sender, pushName);
      const completeText = await getCompleteCommandsText(ctx);
      const randomImage = await pickMenuImage(ctx);
      const adorno = ADORNOS_TEMPORADA[getSeason()];

      const enviado = await enviarMenu(ctx, {
        text: completeText,
        quoted: menuQuoted,
        image: randomImage,
        buttons: [
          {
            type: 'quick_reply',
            text: adorno?.volver || 'Regresar al menú',
            id: `${ZenConfig.prefix}menu`
          },
          {
            type: 'cta_url',
            text: adorno?.canal || 'Canal oficial',
            url: ZenConfig.channelUrl
          }
        ]
      });
      return enviado;
    }

    const normalized = normalizeCategory(key);
    if (CATEGORIA_INFO[normalized]) {
      return drawCategoryMenu(ctx, normalized);
    }

    return sendMenuWithPicker(ctx);
  });
