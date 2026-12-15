/*
 * © Created by AxelDev09 🔥
 * GitHub: https://github.com/AxelDev09
 * Instagram: @axeldev09
 * Deja los créditos we 🗣️
 */

import axios from 'axios';
import { spawn } from 'node:child_process';
import { writeFile, readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SHAZAM_HEADERS = {
  'User-Agent': 'Dalvik/2.1.0 (Linux; U; Android 13; Pixel 7 Build/TQ3A)',
  'Accept': '*/*',
  'Accept-Language': 'en-US',
  'X-Shazam-Platform': 'IPHONE',
  'X-Shazam-AppVersion': '14.1.0'
};

const PAIS = 'US';
const LANG = 'en-US';
const TIMEOUT = 12000;

function mapShazamKey(v) {
  if (!v) return null;
  if (typeof v === 'string') return v;
  if (typeof v === 'object') return Object.values(v)[0] || null;
  return null;
}

async function buscarITunes(query, limit) {
  const { data } = await axios.get('https://itunes.apple.com/search', {
    params: { term: query, media: 'music', entity: 'song', limit: Math.min(limit * 2, 50) },
    timeout: TIMEOUT
  });
  return data?.results || [];
}

async function appleIdsAShazamKeys(appleIds) {
  if (!appleIds.length) return {};
  const url = `https://www.shazam.com/services/sd/s/a2st/${PAIS}/${LANG}/${appleIds.join(',')}`;
  const { data } = await axios.get(url, {
    headers: SHAZAM_HEADERS,
    timeout: TIMEOUT,
    validateStatus: () => true
  });
  if (!data || typeof data !== 'object') return {};
  return data;
}

async function obtenerTrackAbout(key) {
  const url = `https://amp.shazam.com/discovery/v5/${LANG}/${PAIS}/iphone/-/track/${key}?shazamapiversion=v3&video=v3`;
  const { data } = await axios.get(url, {
    headers: SHAZAM_HEADERS,
    timeout: TIMEOUT,
    validateStatus: () => true
  });
  return data || null;
}

function extraerMetadataDeSections(about) {
  const meta = { album: null, label: null, released: null };
  for (const sec of about.sections || []) {
    if (sec.type !== 'SONG') continue;
    for (const m of sec.metadata || []) {
      if (m.title === 'Album') meta.album = m.text;
      if (m.title === 'Label') meta.label = m.text;
      if (m.title === 'Released') meta.released = m.text;
    }
  }
  return meta;
}

function extraerPreviewYAppleMusic(about) {
  const hub = about.hub || {};
  const actions = hub.actions || [];
  const appleId = actions.find(a => a.name === 'apple' && a.type === 'applemusicplay')?.id || null;
  const preview = actions.find(a => a.name === 'apple' && a.type === 'uri')?.uri || null;
  const appleMusicUrl = (hub.options?.[0]?.actions || [])
    .find(a => a.name === 'hub:applemusic:deeplink' && a.type === 'applemusicopen')?.uri
    || (hub.options?.[0]?.actions || []).find(a => a.name === 'hub:applemusic:deeplink')?.uri
    || null;
  const providers = (hub.providers || []).map(p => ({
    tipo: p.type,
    caption: p.caption,
    uri: p.actions?.[0]?.uri || null
  }));
  return { appleId, preview, appleMusicUrl, providers };
}

function normalizarTrack(about, appleId) {
  if (!about) return null;
  const meta = extraerMetadataDeSections(about);
  const { appleId: hubAppleId, preview, appleMusicUrl, providers } = extraerPreviewYAppleMusic(about);
  const share = about.share || {};
  const images = about.images || {};
  return {
    key: String(about.key || ''),
    title: about.title || '(sin título)',
    artist: about.subtitle || '',
    album: meta.album,
    label: meta.label,
    released: meta.released,
    genre: about.genres?.primary || null,
    isrc: about.isrc || null,
    url: share.href || `https://www.shazam.com/track/${about.key}`,
    thumb: images.coverart || images.coverarthq || null,
    coverHq: images.coverarthq || images.coverart || null,
    background: images.background || null,
    preview,
    appleMusicUrl,
    appleId: appleId || hubAppleId,
    providers
  };
}

export async function shazamSearch(query, limit = 5) {
  const q = String(query || '').trim();
  if (!q) throw new Error('La búsqueda no puede estar vacía');

  const n = Math.max(1, Math.min(Number(limit) || 5, 20));

  let songs;
  try {
    songs = await buscarITunes(q, n);
  } catch (e) {
    throw new Error(`No se pudo buscar en iTunes: ${String(e.message).slice(0, 120)}`);
  }

  if (!songs.length) throw new Error('No se encontraron canciones para esa búsqueda');

  const recortadas = songs.slice(0, n);
  const appleIds = recortadas.map(s => s.trackId).filter(Boolean);

  // Intentar mapeo a Shazam; si falla, usar fallback directo de iTunes.
  try {
    const mapa = await appleIdsAShazamKeys(appleIds);
    const pares = recortadas.map(s => ({
      cancion: s,
      key: mapShazamKey(mapa[String(s.trackId)])
    })).filter(x => x.key);

    if (pares.length) {
      const abouts = await Promise.all(
        pares.map(p => obtenerTrackAbout(p.key).catch(() => null))
      );

      const items = pares
        .map((p, i) => {
          const about = abouts[i];
          if (about) return normalizarTrack(about, p.cancion.trackId);
          const s = p.cancion;
          return {
            key: String(p.key),
            title: s.trackName || '(sin título)',
            artist: s.artistName || '',
            album: s.collectionName || null,
            label: null,
            released: s.releaseDate || null,
            genre: s.primaryGenreName || null,
            isrc: null,
            url: `https://www.shazam.com/track/${p.key}`,
            thumb: s.artworkUrl100 || null,
            coverHq: s.artworkUrl100 ? s.artworkUrl100.replace('100x100', '600x600') : null,
            background: null,
            preview: s.previewUrl || null,
            appleMusicUrl: s.trackViewUrl || null,
            appleId: s.trackId || null,
            providers: []
          };
        })
        .filter(Boolean);

      if (items.length) return items;
    }
  } catch (e) {
    // fallback a iTunes
  }

  // Fallback: resultados directos de iTunes
  return recortadas.map(s => ({
    key: String(s.trackId),
    title: s.trackName || '(sin título)',
    artist: s.artistName || '',
    album: s.collectionName || null,
    label: null,
    released: s.releaseDate || null,
    genre: s.primaryGenreName || null,
    isrc: null,
    url: s.trackViewUrl || 'https://music.apple.com',
    thumb: s.artworkUrl100 || null,
    coverHq: s.artworkUrl100 ? s.artworkUrl100.replace('100x100', '600x600') : null,
    background: null,
    preview: s.previewUrl || null,
    appleMusicUrl: s.trackViewUrl || null,
    appleId: s.trackId || null,
    providers: []
  }));
}

function parsearCsvLinea(linea) {
  const out = [];
  let cur = '';
  let enComillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (c === '"') {
      if (enComillas && linea[i + 1] === '"') { cur += '"'; i++; }
      else enComillas = !enComillas;
    } else if (c === ',' && !enComillas) {
      out.push(cur); cur = '';
    } else {
      cur += c;
    }
  }
  out.push(cur);
  return out;
}

export async function shazamCharts(country = 'world', limit = 20) {
  const pais = String(country || 'world').trim().toLowerCase().replace(/[^a-z0-9\-]/g, '');
  const n = Math.max(1, Math.min(Number(limit) || 20, 200));

  let csv;
  try {
    const { data } = await axios.get(`https://www.shazam.com/services/charts/csv/top-200/${pais}/`, {
      headers: SHAZAM_HEADERS,
      timeout: TIMEOUT,
      validateStatus: () => true
    });
    csv = data;
  } catch (e) {
    throw new Error(`No se pudo obtener el chart de Shazam: ${String(e.message).slice(0, 120)}`);
  }

  if (!csv || typeof csv !== 'string') throw new Error('El chart de Shazam devolvió una respuesta vacía');

  const lineas = csv.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const idxHeader = lineas.findIndex(l => /^Rank,Artist,Title$/i.test(l));
  if (idxHeader === -1) throw new Error('El CSV de Shazam no tiene el formato esperado');

  const filas = lineas.slice(idxHeader + 1, idxHeader + 1 + n);
  if (!filas.length) throw new Error('El chart de Shazam no tiene canciones');

  return filas.map((linea) => {
    const [rank, artist, title] = parsearCsvLinea(linea);
    return {
      rank: Number(rank) || null,
      title: title || '(sin título)',
      artist: artist || '',
      country: pais
    };
  });
}

export async function shazamTrack(key) {
  const k = String(key || '').replace(/[^0-9]/g, '');
  if (!k) throw new Error('El ID de Shazam no es válido');

  const about = await obtenerTrackAbout(k);
  if (!about) throw new Error('No se pudo obtener la información del track');
  const item = normalizarTrack(about);
  if (!item) throw new Error('No se pudo normalizar la información del track');
  return item;
}

export async function shazamRecognize(audioBuffer) {
  if (!audioBuffer || !(audioBuffer instanceof Buffer)) {
    const e = new Error('Se requiere un Buffer de audio válido');
    e.formato = true;
    throw e;
  }
  if (audioBuffer.length < 1024) {
    const e = new Error('El audio es demasiado corto para reconocer');
    e.formato = true;
    throw e;
  }

  let shazamio;
  try {
    shazamio = (await import('shazamio-api')).default;
  } catch {
    throw new Error('shazamio-api no está instalado, no se puede reconocer audio');
  }

  let resultado;
  try {
    resultado = await shazamio.recognize(audioBuffer);
  } catch (e) {
    const msg = (typeof e === 'string') ? e : (e?.message || String(e));
    if (/NoMatch/i.test(msg) || /no se pudo reconocer/i.test(msg) || e?.name === 'NoMatchesFoundError') {
      throw new Error('No se pudo reconocer la canción. Probá con un audio más largo o más limpio.');
    }
    if (e?.name === 'ShazamNetworkError' || /Failed to reach Shazam|Shazam responded with HTTP|timeout/i.test(msg)) {
      throw new Error(`Error de red al reconocer el audio: ${String(msg).slice(0, 120)}`);
    }
    const err = new Error(`Error al reconocer el audio: ${String(msg).slice(0, 120)}`);
    err.formato = true;
    throw err;
  }

  if (!resultado?.track) {
    throw new Error('No se pudo reconocer la canción');
  }

  const item = normalizarTrack(resultado.track);
  if (!item) throw new Error('No se pudo normalizar el resultado del reconocimiento');

  item.matches = (resultado.matches || []).slice(0, 3).map(m => ({
    id: m.id,
    offset: m.offset,
    timeskew: m.timeskew,
    frequencyskew: m.frequencyskew
  }));
  item.tagid = resultado.tagid || null;

  return item;
}

async function extraerAudioDeVideo(videoBuffer, offsetSec = 0) {
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const videoFile = join(tmpdir(), `shazam_vid_${id}.tmp`);
  const audioFile = join(tmpdir(), `shazam_aud_${id}.wav`);

  try {
    await writeFile(videoFile, videoBuffer);

    await new Promise((resolve, reject) => {
      const args = ['-v', 'quiet'];
      if (offsetSec > 0) args.push('-ss', String(offsetSec));
      args.push(
        '-i', videoFile,
        '-vn',
        '-ac', '1',
        '-ar', '16000',
        '-t', '30',
        '-f', 'wav',
        '-y',
        audioFile
      );
      const proc = spawn('ffmpeg', args);
      let errMsg = '';
      proc.stderr.on('data', (d) => { errMsg += d.toString().slice(0, 300); });
      proc.on('close', (code) => {
        if (code === 0) return resolve();
        const e = new Error(`ffmpeg no pudo extraer el audio (código ${code}): ${errMsg.slice(0, 150)}`);
        e.formato = true;
        reject(e);
      });
      proc.on('error', (err) => {
        if (err.code === 'ENOENT') {
          const e = new Error('ffmpeg no está instalado');
          e.formato = true;
          return reject(e);
        }
        err.formato = true;
        reject(err);
      });
    });

    return await readFile(audioFile);
  } finally {
    await unlink(videoFile).catch(() => {});
    await unlink(audioFile).catch(() => {});
  }
}

export async function shazamRecognizeVideo(videoBuffer) {
  if (!videoBuffer || !Buffer.isBuffer(videoBuffer)) {
    const e = new Error('Se requiere un Buffer de video válido');
    e.formato = true;
    throw e;
  }
  if (videoBuffer.length < 2048) {
    const e = new Error('El video es demasiado corto para procesar');
    e.formato = true;
    throw e;
  }

  const offsets = [0, 15, 30, 60];

  for (const offset of offsets) {
    try {
      const audioBuffer = await extraerAudioDeVideo(videoBuffer, offset);
      if (audioBuffer.length < 1024) continue;
      const resultado = await shazamRecognize(audioBuffer);
      return resultado;
    } catch (e) {
      if (!/NoMatch|no se pudo reconocer/i.test(String(e.message || ''))) {
        throw e;
      }
    }
  }

  throw new Error('No se pudo reconocer la canción en ninguna parte del video. Probá con un video más largo o con audio más claro.');
}
