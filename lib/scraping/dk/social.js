/*
 * © Created by AxelDev09 🔥
 * Port ESM del scraper social (postfetch) de DK para ZenBot.
 */

import { spawn } from 'node:child_process';
import { writeFile, readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PLATAFORMAS_SOPORTADAS = new Set([
  'facebook', 'instagram', 'tiktok', 'twitter', 'youtube',
  'linkedin', 'soundcloud', 'threads', 'spotify'
]);

const TIMEOUT_MS = 15000;

let _postfetchCache = null;
async function getPostfetch() {
  if (!_postfetchCache) _postfetchCache = await import('@postfetch/core');
  return _postfetchCache;
}

function traducirError(e) {
  const msg = String(e?.message || e).toLowerCase();
  if (msg === 'timeout' || msg.includes('tiempo de espera')) return new Error('Tiempo de espera agotado al resolver el enlace');
  if (msg.includes('private') || msg.includes('loginrequired')) return new Error('El contenido es privado o requiere iniciar sesión');
  if (msg.includes('notfound') || msg.includes('deleted')) return new Error('No se encontró el contenido. Puede haber sido eliminado');
  if (msg.includes('agerestricted')) return new Error('El contenido tiene restricción de edad y no es accesible sin sesión');
  if (msg.includes('itemstruct')) return new Error('No se pudo leer el video. La plataforma cambió su estructura o el video está restringido');
  if (msg.includes('no matching youtube video')) return new Error('Spotify: no se encontró un video correspondiente en YouTube para este track');
  if (msg.includes('403') || msg.includes('forbidden')) return new Error('La plataforma bloqueó la petición');
  if (msg.includes('404')) return new Error('No se encontró el contenido en la plataforma');
  return new Error(`No se pudo resolver el enlace: ${String(e.message || e).slice(0, 120)}`);
}

async function resolver(url) {
  const raw = String(url || '').trim();
  if (!raw) throw new Error('La URL no puede estar vacía');
  const { postfetch, detect } = await getPostfetch();
  let plataforma;
  try { plataforma = detect(raw); } catch { throw new Error('La URL no corresponde a una plataforma soportada'); }
  if (!PLATAFORMAS_SOPORTADAS.has(plataforma)) throw new Error(`La plataforma "${plataforma}" no está soportada`);
  let resultado;
  try {
    resultado = await Promise.race([
      postfetch(raw),
      new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), TIMEOUT_MS))
    ]);
  } catch (e) { throw traducirError(e); }
  return { plataforma, resultado };
}

function normalizarAutor(autor) {
  if (!autor) return { name: null, handle: null, verified: null, url: null, avatar: null };
  if (typeof autor === 'string') return { name: autor, handle: null, verified: null, url: null, avatar: null };
  return {
    name: autor.name || null, handle: autor.handle || null,
    verified: autor.verified ?? null, url: autor.url || null, avatar: autor.avatar || null
  };
}

function normalizarItem(item, meta, plataforma) {
  return {
    platform: plataforma,
    title: meta.title || item.filename || `${plataforma} media`,
    description: meta.text || null,
    url: item.url || null, thumb: null,
    kind: item.kind || null, mime: item.mime || null, filename: item.filename || null,
    headers: item.headers || null, hls: item.hls === true,
    audio: item.audio?.url || null,
    author: normalizarAutor(meta.author),
    stats: {
      likeCount: meta.likeCount ?? null, commentCount: meta.commentCount ?? null,
      shareCount: meta.shareCount ?? null, viewCount: meta.viewCount ?? null
    },
    createdAt: meta.createdAt || null, nsfw: meta.nsfw ?? null, extra: meta.extra || null
  };
}

function mapearResultado(resultado, plataforma, limit) {
  const items = Array.isArray(resultado?.items) ? resultado.items : [];
  if (!items.length) throw new Error('No se encontraron medios en la URL');
  const meta = resultado.metadata || {};
  const n = Math.max(1, Math.min(Number(limit) || 10, 50));
  return items.slice(0, n).map((it) => normalizarItem(it, meta, plataforma));
}

async function porPlataforma(url, limit, esperada) {
  const { plataforma, resultado } = await resolver(url);
  if (plataforma !== esperada) throw new Error(`La URL no es de ${esperada} (se detectó "${plataforma}")`);
  return mapearResultado(resultado, plataforma, limit);
}

export async function socialDl(url, limit = 10) {
  const { plataforma, resultado } = await resolver(url);
  return mapearResultado(resultado, plataforma, limit);
}

export async function facebookDl(url, limit = 10) { return porPlataforma(url, limit, 'facebook'); }
export async function instagramDl(url, limit = 10) { return porPlataforma(url, limit, 'instagram'); }
export async function tiktokDl(url, limit = 10) { return porPlataforma(url, limit, 'tiktok'); }
export async function twitterDl(url, limit = 10) { return porPlataforma(url, limit, 'twitter'); }
export async function youtubeSocialDl(url, limit = 10) { return porPlataforma(url, limit, 'youtube'); }
export async function linkedinDl(url, limit = 10) { return porPlataforma(url, limit, 'linkedin'); }
export async function soundcloudDl(url, limit = 10) { return porPlataforma(url, limit, 'soundcloud'); }
export async function threadsDl(url, limit = 10) { return porPlataforma(url, limit, 'threads'); }
export async function spotifySocialDl(url, limit = 10) { return porPlataforma(url, limit, 'spotify'); }

export async function extraerAudioMp3(videoBuffer) {
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const videoFile = join(tmpdir(), `yt_vid_${id}.mp4`);
  const audioFile = join(tmpdir(), `yt_aud_${id}.mp3`);
  try {
    await writeFile(videoFile, videoBuffer);
    await new Promise((resolve, reject) => {
      const proc = spawn('ffmpeg', [
        '-v', 'quiet', '-i', videoFile, '-vn', '-ac', '2', '-ar', '44100',
        '-b:a', '192k', '-f', 'mp3', '-y', audioFile
      ]);
      let errMsg = '';
      proc.stderr.on('data', (d) => { errMsg += d.toString().slice(0, 300); });
      proc.on('close', (code) => {
        if (code === 0) return resolve();
        reject(new Error(`ffmpeg no pudo extraer el audio (código ${code}): ${errMsg.slice(0, 150)}`));
      });
      proc.on('error', (err) => {
        if (err.code === 'ENOENT') return reject(new Error('ffmpeg no está instalado'));
        reject(err);
      });
    });
    return await readFile(audioFile);
  } finally {
    await unlink(videoFile).catch(() => {});
    await unlink(audioFile).catch(() => {});
  }
}

export async function youtubeAudioDl(url) {
  const items = await youtubeSocialDl(url, 1);
  const item = items[0];
  if (!item?.url) throw new Error('No se encontró video de YouTube para esa URL');
  let videoBuffer;
  try {
    const res = await fetch(item.url, { headers: item.headers || {} });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    videoBuffer = Buffer.from(await res.arrayBuffer());
  } catch (e) {
    throw new Error(`No se pudo descargar el video de YouTube: ${String(e.message).slice(0, 120)}`);
  }
  const audioBuffer = await extraerAudioMp3(videoBuffer);
  return {
    platform: 'youtube', title: item.title, author: item.author,
    url: item.url,
    filename: (item.title || 'youtube_audio').replace(/[^a-zA-Z0-9_\- ]+/g, '').trim().slice(0, 80) + '.mp3',
    mime: 'audio/mpeg', kind: 'audio', audioBuffer
  };
}
