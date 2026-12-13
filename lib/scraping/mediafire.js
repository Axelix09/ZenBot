/*
 * © Created by AxelDev09 🔥
 * GitHub: https://github.com/AxelDev09
 * Instagram: @axeldev09
 * Deja los créditos we 🗣️
 */

import axios from 'axios';
import * as cheerio from 'cheerio';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Linux; Android 11; Redmi Note 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
  'Accept-Language': 'es-ES,es;q=0.9,en-US;q=0.8,en;q=0.7',
  'Cache-Control': 'no-cache',
  'Pragma': 'no-cache'
};

const TIMEOUT = 15000;

const parseKey = (url) => url.match(/mediafire\.com\/file\/([a-zA-Z0-9]+)/i)?.[1] || null;

function getNameFromUrl(url) {
  try {
    const parts = url.split('?')[0].split('/file/');
    if (parts.length >= 2) {
      const filenamePart = parts[1].split('/')[1];
      if (filenamePart) return decodeURIComponent(filenamePart).replace(/_/g, ' ').trim();
    }
  } catch {}
  return 'MediaFire File';
}

function normalizeLink(link) {
  if (!link || typeof link !== 'string') return null;
  let out = link.replace(/&amp;/g, '&').trim();
  if (out.startsWith('//')) out = 'https:' + out;
  return out;
}

function isDirectDownloadLink(link) {
  try {
    return /^download\d+\.mediafire\.com$/i.test(new URL(normalizeLink(link)).hostname);
  } catch {
    return false;
  }
}

function extraerHrefConDkey(html) {
  const m = html.match(/href="([^"]*dkey[^"]*)"/i);
  if (!m) return null;
  return normalizeLink(m[1]);
}

function extraerUrlDirecta(html) {
  const urls = [...new Set(html.match(/https?:\/\/download\d+\.mediafire\.com\/[^\s"'<>)]+/gi) || [])];
  return urls.find(isDirectDownloadLink) || null;
}

function extraerMetadata(html) {
  const $ = cheerio.load(html);
  let size = 'N/A';
  let uploaded = 'N/A';
  $('ul.details li, .details li').each((_, el) => {
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (/file size/i.test(text)) size = text.replace(/file size[:\s]*/i, '').trim();
    if (/uploaded/i.test(text)) uploaded = text.replace(/uploaded[:\s]*/i, '').trim();
  });
  return { size, uploaded };
}

async function tryPage(url) {
  const canonicalUrl = url.split('?')[0].split('#')[0];

  const res1 = await axios.get(canonicalUrl, {
    headers: HEADERS,
    timeout: TIMEOUT,
    validateStatus: () => true
  });

  if (res1.status >= 400) {
    throw new Error(`HTTP ${res1.status} (posible bloqueo de IP del servidor)`);
  }

  const html1 = res1.data || '';
  if (html1.includes('cf-browser-verification') || html1.includes('Checking your browser')) {
    throw new Error('Cloudflare bloqueó la petición.');
  }

  const urlIntermedia = extraerHrefConDkey(html1);
  if (!urlIntermedia) {
    throw new Error('La página no contiene el enlace intermedio con dkey.');
  }

  const cookies = (res1.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

  const res2 = await axios.get(urlIntermedia, {
    headers: {
      ...HEADERS,
      Referer: canonicalUrl,
      ...(cookies ? { Cookie: cookies } : {})
    },
    timeout: TIMEOUT,
    maxRedirects: 0,
    validateStatus: () => true
  });

  if (res2.status >= 400) {
    throw new Error(`HTTP ${res2.status} en la página intermedia`);
  }

  const html2 = typeof res2.data === 'string' ? res2.data : '';

  let directa = extraerUrlDirecta(html2);

  if (!directa && res2.status >= 300 && res2.status < 400 && res2.headers.location) {
    const loc = normalizeLink(res2.headers.location);
    if (isDirectDownloadLink(loc)) directa = loc;
  }

  if (!directa) {
    throw new Error('La página intermedia no contiene un enlace de descarga directo.');
  }

  const meta = extraerMetadata(html1);
  return { link: directa, size: meta.size, uploaded: meta.uploaded };
}

export async function mediafireDownload(url) {
  if (!url || typeof url !== 'string' || !/mediafire\.com\/file\//i.test(url)) {
    throw new Error('URL de MediaFire inválida.');
  }

  const key = parseKey(url);
  if (!key) throw new Error('No se pudo extraer la quick_key de la URL.');

  const name = getNameFromUrl(url);

  let info;
  try {
    info = await tryPage(url);
  } catch (e) {
    throw new Error(`No se pudo obtener el enlace de descarga: ${e.message}`);
  }

  return {
    key,
    name,
    size: info.size,
    uploaded: info.uploaded,
    download: info.link,
    url
  };
}

export const mediafireInfo = mediafireDownload;
