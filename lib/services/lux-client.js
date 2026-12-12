import axios from 'axios';
// Scrapers locales (cifrados en lib/scraping/lux/luxpack.part*). Sin LuxInfinity
// para las rutas portadas; el resto sigue por HTTP.
import { loadPack } from '../scraping/lux/_luxpack.js';
import { entero, texto } from './lux-helpers.js';

const RUTAS_LOCALES = {
  '/api/search/youtube': (pack, p) => pack.ytsearch(texto(p.query), entero(p.limit, 10)),
  '/api/tools/stalk/ig': (pack, p) => pack.igStalk(texto(p.username)),
  '/api/tiktok': (pack, p) => pack.tiktokDownload(texto(p.url)),
  '/api/ig': (pack, p) => pack.igDownload(texto(p.url)),
  '/api/twitter': (pack, p) => pack.twtDownload(texto(p.url)),
  '/api/facebook': (pack, p) => pack.fgetDownload(texto(p.url)),
  '/api/threads': (pack, p) => pack.threadsDownload(texto(p.url)),
  '/api/gdrive': (pack, p) => pack.gdriveInfo(texto(p.url)),
  '/api/mediafire': (pack, p) => pack.mediafireInfo(texto(p.url)),
  '/api/search/deezer': (pack, p) => pack.deezerFind(texto(p.query), entero(p.limit, 10)),
  '/api/deezer': (pack, p) => pack.deezerTrack(texto(p.query)),
  '/api/an1/search': (pack, p) => pack.an1Search(texto(p.query), entero(p.limit, 10)),
  '/api/an1/download': (pack, p) => pack.an1Download(texto(p.query)),
  '/api/aptoide/search': (pack, p) => pack.aptoideSearch(texto(p.query), entero(p.limit, 10)),
  '/api/aptoide/info': (pack, p) => pack.aptoideInfo(texto(p.query)),
  '/api/search/tiktok': (pack, p) => pack.tiktokSearch(texto(p.query), entero(p.limit, 10)),
  '/api/tools/stalk/tiktok': (pack, p) => pack.tiktokStalk(texto(p.username)),
  '/api/search/giphy': (pack, p) => pack.giphy(texto(p.query), entero(p.limit, 5)),
  '/api/tools/lyrics': (pack, p) => pack.getLyrics(texto(p.query)),
  '/api/search/pinterest': (pack, p) => pack.pinsearch(texto(p.query), entero(p.limit, 50)),
  '/api/nsfw/nhentai/search': (pack, p) => pack.nhSearch(texto(p.query))
};

const BASE = (process.env.LUX_API_URL || 'https://luxinfinity.vercel.app').replace(/\/+$/, '');

export const http = axios.create({
  baseURL: BASE,
  timeout: 60000,
  headers: { Accept: 'application/json' }
});

export const luxBase = BASE;

export async function lux(path, params = {}) {
  const local = RUTAS_LOCALES[path];
  if (local) {
    try {
      return await local(await loadPack(), params);
    } catch (error) {
      throw new Error(error?.message || 'El scraper local falló');
    }
  }

  let response;
  try {
    response = await http.get(path, { params });
  } catch (error) {
    const message = error?.response?.data?.message || (error.code === 'ECONNABORTED' ? 'LuxInfinity tardó demasiado' : 'LuxInfinity no respondió');
    throw new Error(message);
  }

  const body = response.data;
  if (!body || body.status === false) throw new Error(body?.message || 'LuxInfinity no devolvió datos');
  return body.data;
}
