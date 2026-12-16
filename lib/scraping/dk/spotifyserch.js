/*
 * © Created by AxelDev09 🔥
 * Port ESM del buscador de Spotify de DK para ZenBot.
 */

import axios from 'axios';
import { existsSync } from 'node:fs';

const UA = 'Mozilla/5.0 (Linux; Android 11; Redmi Note 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const PATHFINDER = 'https://api-partner.spotify.com/pathfinder/v1/query';
const EMBED_URL = 'https://open.spotify.com/embed/track/4cOdK2wGLETKBW3PvgPWqT';
const SEARCH_HASH = 'eff59fa0a3d026b88b56fddbcf4bdfa16a186b8175a5c1a358c072e053c2e5b0';
const TOKEN_TTL_MS = 55 * 60 * 1000;

let cacheToken = null;
let cacheExpira = 0;
let refrescando = null;

async function obtenerConfiguracionNavegador() {
  if (process.env.CHROMIUM_PATH && existsSync(process.env.CHROMIUM_PATH)) {
    return {
      executablePath: process.env.CHROMIUM_PATH,
      args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
      headless: true
    };
  }
  const prefijo = process.env.PREFIX || '';
  const candidatosTermux = [
    prefijo ? `${prefijo}/bin/chromium-browser` : null,
    prefijo ? `${prefijo}/bin/chromium` : null
  ].filter(Boolean);
  const local = candidatosTermux.find((r) => existsSync(r));
  if (local) {
    return {
      executablePath: local,
      args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
      headless: true
    };
  }
  try {
    const { default: chromium } = await import('@sparticuz/chromium');
    return {
      executablePath: await chromium.executablePath(),
      args: chromium.args,
      headless: 'shell'
    };
  } catch {
    throw new Error('No se pudo obtener el token de Spotify desde el embed (falló Chromium).');
  }
}

async function extraerTokenDelEmbedHttp() {
  const { data: html } = await axios.get(EMBED_URL, {
    headers: {
      'User-Agent': UA,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8'
    },
    timeout: 12000,
    responseType: 'text',
    validateStatus: (s) => s >= 200 && s < 400
  });
  const texto = String(html || '');
  const match = texto.match(/"accessToken"\s*:\s*"([^"]+)"/);
  if (!match?.[1]) throw new Error('El embed de Spotify no trajo accessToken');
  return match[1];
}

async function extraerTokenDelEmbed() {
  // Primero sin navegador: el HTML del embed ya trae el accessToken.
  try {
    return await extraerTokenDelEmbedHttp();
  } catch {}
  let puppeteer;
  try {
    puppeteer = (await import('puppeteer-core')).default;
  } catch {
    throw new Error('puppeteer-core no está instalado, no se puede renovar el token de Spotify');
  }
  const config = await obtenerConfiguracionNavegador();
  const browser = await puppeteer.launch(config);
  try {
    const page = await browser.newPage();
    await page.setUserAgent(UA);
    let token = null;
    page.on('response', async (res) => {
      if (token) return;
      const ct = res.headers()['content-type'] || '';
      if (!ct.includes('application/json')) return;
      const body = await res.text().catch(() => '');
      if (!body.includes('accessToken')) return;
      try {
        const j = JSON.parse(body);
        token = j.accessToken || j.data?.accessToken || null;
      } catch {}
    });
    await page.goto(EMBED_URL, { waitUntil: 'networkidle2', timeout: 30000 });
    await new Promise((r) => setTimeout(r, 2000));
    if (!token) {
      const html = await page.content();
      const match = html.match(/"accessToken"\s*:\s*"([^"]+)"/);
      if (match) token = match[1];
    }
    if (!token) {
      token = await page.evaluate(() => {
        for (const k of Object.keys(localStorage)) {
          const v = localStorage.getItem(k);
          if (v && v.includes('accessToken')) {
            const m = v.match(/"accessToken"\s*:\s*"([^"]+)"/);
            if (m) return m[1];
          }
        }
        return null;
      });
    }
    if (!token) throw new Error('No se pudo obtener el token de Spotify desde el embed');
    return token;
  } finally {
    await browser.close().catch(() => {});
  }
}

async function obtenerToken(force = false) {
  const ahora = Date.now();
  if (!force && cacheToken && ahora < cacheExpira) return cacheToken;
  if (refrescando) return refrescando;
  refrescando = (async () => {
    try {
      const token = await extraerTokenDelEmbed();
      cacheToken = token;
      cacheExpira = Date.now() + TOKEN_TTL_MS;
      return token;
    } finally { refrescando = null; }
  })();
  return refrescando;
}

async function buscarConToken(token, q, n) {
  const body = {
    variables: {
      searchTerm: q, offset: 0, limit: Math.max(n, 10),
      numberOfTopResults: Math.max(1, Math.min(n, 10)),
      includeAudiobooks: false, includePreReleases: true,
      includeAlbumPreReleases: false, includeAuthors: false,
      includeEpisodeContentRatingsV2: false
    },
    operationName: 'searchDesktop',
    extensions: { persistedQuery: { version: 1, sha256Hash: SEARCH_HASH } }
  };
  return axios.post(PATHFINDER, body, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json;charset=UTF-8',
      'Accept': 'application/json',
      'Referer': 'https://open.spotify.com/',
      'Origin': 'https://open.spotify.com',
      'app-platform': 'WebPlayer',
      'User-Agent': UA
    },
    timeout: 10000
  });
}

export async function spotifySearch(query, limit = 10) {
  const q = String(query || '').trim();
  if (!q) throw new Error('La búsqueda no puede estar vacía');
  const n = Math.max(1, Math.min(Number(limit) || 10, 50));
  let token = await obtenerToken();
  let res;
  try {
    res = await buscarConToken(token, q, n);
  } catch (e) {
    if (e.response?.status === 401) {
      cacheToken = null; cacheExpira = 0;
      token = await obtenerToken(true);
      res = await buscarConToken(token, q, n);
    } else if (e.response?.status === 429) {
      throw new Error('Spotify limitó las búsquedas temporalmente. Esperá un momento y reintentá.');
    } else {
      throw new Error(`No se pudo buscar en Spotify: ${String(e.message).slice(0, 120)}`);
    }
  }
  const items = res.data?.data?.searchV2?.tracksV2?.items || [];
  const tracks = items.map((it) => {
    const t = it?.item?.data || it?.data;
    if (!t) return null;
    const id = (t.uri || '').replace('spotify:track:', '') || t.id;
    if (!id) return null;
    return {
      id,
      title: t.name || '(sin título)',
      artist: (t.artists?.items || []).map((a) => a.profile?.name).filter(Boolean).join(', '),
      album: t.albumOfTrack?.name || null,
      url: `https://open.spotify.com/track/${id}`,
      thumb: t.albumOfTrack?.coverArt?.sources?.[0]?.url || null,
      duration: null
    };
  }).filter(Boolean);
  if (!tracks.length) throw new Error('No se encontraron resultados en Spotify para esa búsqueda');
  return tracks.slice(0, n);
}
