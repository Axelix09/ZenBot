import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { nsfwMedia } from '../services/scrapers.js';

const ENDPOINTS = {
  anal: 'anal',
  ass: 'ass',
  blowjob: 'blowjob',
  boobs: 'boobs',
  cum: 'cum',
  fuck: 'fuck',
  gangbang: 'gangbang',
  grils: 'grils',
  nekonsfw: 'nekonsfw',
  pussylick: 'pussylick',
  solo: 'solo',
  yuri: 'yuri',
  cuckold: 'fuck',
  eba: 'grils',
  foot: 'grils',
  hentai: 'nekonsfw',
  milf: 'grils',
  pussy: 'pussylick',
  dick: 'cum',
  sex: 'fuck',
  sexo: 'fuck',
  tetas: 'boobs',
  tocarse: 'solo',
  mojada: 'solo',
  mamar: 'blowjob',
  chupar: 'pussylick',
  culo: 'ass',
  coreana: 'grils',
  penetrar: 'anal',
  pies: 'grils',
  girls: 'grils',
  neko: 'nekonsfw'
};

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'database', 'json', 'nsfw');
const BLOCKED = /(^|[^a-z0-9])(loli|lolis|lolicon|lolikaku|shota|shotacon|underage|toddler|child|children|preteen|minor)([^a-z0-9]|$)/;
const cache = new Map();

const listaLocal = (endpoint) => {
  if (cache.has(endpoint)) return cache.get(endpoint);
  let lista = [];
  try {
    const data = JSON.parse(readFileSync(path.join(DIR, `${endpoint}.json`), 'utf8'));
    if (Array.isArray(data)) {
      lista = data.filter((url) => (
        typeof url === 'string' && /^https?:\/\//i.test(url) && !BLOCKED.test(url.toLowerCase())
      ));
    }
  } catch {}
  cache.set(endpoint, lista);
  return lista;
};

export const hasNsfwCategory = (name) => Boolean(ENDPOINTS[String(name).toLowerCase()]);

export async function randomMedia(name) {
  const endpoint = ENDPOINTS[String(name).toLowerCase()];
  if (!endpoint) throw new Error(`categoría nsfw desconocida: ${name}`);
  const local = listaLocal(endpoint);
  if (local.length) return local[Math.floor(Math.random() * local.length)];
  return nsfwMedia(endpoint);
}
