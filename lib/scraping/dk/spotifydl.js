/*
 * © Created by AxelDev09 🔥
 * Port ESM del scraper de descarga de Spotify de DK para ZenBot.
 */

import axios from 'axios';
import https from 'node:https';

const BASE = 'https://www.spotify-downloader.net';
const UA = 'Mozilla/5.0 (Linux; Android 11; Redmi Note 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const MAX_TIEMPO_MS = 27000;
const DELAYS = [300, 500, 800, 1300];
const DELAY_FIJO = 1300;

const cliente = axios.create({
  baseURL: BASE,
  timeout: 12000,
  httpsAgent: new https.Agent({ keepAlive: true, maxSockets: 4 }),
  headers: { 'User-Agent': UA, Referer: `${BASE}/`, Origin: BASE }
});

function urlCompleta(u) {
  if (!u) return null;
  if (u.startsWith('http')) return u;
  return `${BASE}${u.startsWith('/') ? '' : '/'}${u}`;
}

async function esperarJob(id) {
  const t0 = Date.now();
  let i = 0;
  let ultimo = null;
  while (Date.now() - t0 < MAX_TIEMPO_MS) {
    const delay = i < DELAYS.length ? DELAYS[i] : DELAY_FIJO;
    await new Promise((r) => setTimeout(r, delay));
    i++;
    let data;
    try {
      ({ data } = await cliente.get(`/api/convert/${id}/`));
    } catch { continue; }
    ultimo = data;
    if (data.status === 'error') throw new Error(data.error || 'La conversión falló en el sitio');
    const descarga = data.downloadUrl || data.tracks?.[0]?.downloadUrl;
    if ((data.status === 'ready' || data.status === 'done') && descarga) {
      return { final: data, parcial: false };
    }
  }
  if (ultimo?.tracks?.length) return { final: ultimo, parcial: true };
  throw new Error('La conversión tardó demasiado. Probá con una playlist o álbum más chico.');
}

export async function spotifyDlDownload(url, limit = 50) {
  let job;
  try {
    const { data } = await cliente.post('/api/convert/',
      { url, format: 'mp3', quality: 320 },
      { headers: { 'Content-Type': 'application/json' } }
    );
    job = data;
  } catch (e) {
    const msg = e.response?.data?.error || e.message;
    throw new Error(`No se pudo iniciar la conversión en Spotify Downloader: ${String(msg).slice(0, 150)}`);
  }
  if (!job?.id) throw new Error('El servicio de conversión no devolvió un trabajo válido');
  const urlDirecta = job.downloadUrl || job.tracks?.[0]?.downloadUrl;
  const { final, parcial } = urlDirecta && (job.status === 'done' || job.status === 'ready')
    ? { final: job, parcial: false }
    : await esperarJob(job.id);
  const pistas = (final.tracks || []).slice(0, limit);
  if (!pistas.length) throw new Error('No se encontraron pistas en el enlace');
  const items = pistas.map((t) => {
    const u = urlCompleta(t.downloadUrl || final.downloadUrl || final.zipUrl);
    return {
      title: t.title || 'Pista de Spotify',
      artist: t.artist || '',
      album: t.album || '',
      url: u,
      thumb: urlCompleta(t.cover) || null,
      duration: t.durationSec ? `${Math.floor(t.durationSec / 60)}:${String(t.durationSec % 60).padStart(2, '0')}` : null,
      quality: '320kbps MP3',
      ...(parcial && !u ? { pending: true } : {})
    };
  });
  const conUrl = items.filter((it) => it.url);
  if (!conUrl.length) throw new Error('La conversión todavía no está lista. Reintentá en unos segundos o usá un enlace más corto.');
  if (items.length > 1 && final.zipUrl) items[0].zip = urlCompleta(final.zipUrl);
  return items;
}
