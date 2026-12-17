import axios from 'axios';
import { ZenCommand } from '../../lib/core/factory.js';
import { Soul } from '../../soul.js';
import { ZenConfig } from '../../zen.config.js';
import { STREAK_ACTIVATION_DAYS } from '../../lib/database/userCore.js';
import { getEngineName } from '../../lib/database/db.js';
import { getMenuQuoted } from '../../lib/messaging/fakeQuoted.js';
import { getSubBotSettings } from '../../lib/runtime/subbot-settings.js';
import { getSeason } from '../../lib/runtime/season.js';
import { fuenteTitulo } from '../../lib/messaging/text.js';

const READ_MORE = String.fromCharCode(8206).repeat(4000);

const enviarMenu = async (ctx, { text, buttons = [], leerMas = false, minimalFallback = false, quoted, image, messageParamsJson }) => {
  try {
    return await ctx.sock.sendButtons(ctx.chat, {
      text,
      image: image ?? (await pickMenuImage(ctx)),
      buttons,
      leerMas,
      minimalFallback,
      quoted,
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
  'https://i.ibb.co/5D2Jb6G/170112-anime-gojo-satoru-sa