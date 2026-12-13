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

export const hasNsfwCategory = (name) => Boolean(ENDPOINTS[String(name).toLowerCase()]);

export async function randomMedia(name) {
  const endpoint = ENDPOINTS[String(name).toLowerCase()];
  if (!endpoint) throw new Error(`categoría nsfw desconocida: ${name}`);
  return nsfwMedia(endpoint);
}
