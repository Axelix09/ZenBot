/*
 * © Created by AxelDev09 🔥
 * Port ESM del scraper de totallynotdavid de DK para ZenBot.
 */

let _tndCache = null;
async function getTnd() {
  if (!_tndCache) _tndCache = await import('@totallynotdavid/downloader');
  return _tndCache;
}

function normalizarAutor(a) {
  if (!a) return { name: null, handle: null };
  if (typeof a === 'string') {
    const m = a.match(/^(.+?)\s*\(@?([^)]+)\)$/);
    if (m) return { name: m[1].trim(), handle: m[2].trim() };
    return { name: a, handle: null };
  }
  return { name: a.name || null, handle: a.handle || a.username || null, avatar: a.avatar || null };
}

function timestampAIso(t) {
  if (!t) return null;
  const ms = t > 1e12 ? t : t * 1000;
  return new Date(ms).toISOString();
}

export async function tndInstagram(url, limit = 10) {
  if (!url) throw new Error('La URL de Instagram no puede estar vacía');
  const { resolve } = await getTnd();
  let r;
  try { r = await resolve(url); }
  catch (e) { throw new Error(`No se pudo resolver Instagram: ${String(e.message).slice(0, 120)}`); }
  const items = Array.isArray(r?.urls) ? r.urls : [];
  if (!items.length) throw new Error('No se encontraron medios en el post');
  const meta = r.meta || {};
  const author = normalizarAutor(meta.author);
  return items.slice(0, limit).map((it) => ({
    platform: 'instagram', title: meta.title || 'Instagram post',
    url: it.url, filename: it.filename || null, kind: it.type || 'video',
    thumb: meta.thumbnail || null, author,
    stats: { likeCount: meta.likes ?? null, commentCount: meta.comments ?? null },
    createdAt: timestampAIso(meta.timestamp)
  }));
}

export async function tndTwitter(url, limit = 10) {
  if (!url) throw new Error('La URL de Twitter/X no puede estar vacía');
  const { resolve } = await getTnd();
  let r;
  try { r = await resolve(url); }
  catch (e) { throw new Error(`No se pudo resolver Twitter/X: ${String(e.message).slice(0, 120)}`); }
  const items = Array.isArray(r?.urls) ? r.urls : [];
  if (!items.length) throw new Error('No se encontraron medios en el tweet');
  const meta = r.meta || {};
  const author = normalizarAutor(meta.author);
  const titulo = (meta.title || 'Tweet').slice(0, 100);
  return items.slice(0, limit).map((it) => ({
    platform: 'twitter', title: titulo, description: meta.title || null,
    url: it.url, filename: it.filename || null, kind: it.type || 'video',
    thumb: meta.thumbnail || null, author,
    stats: {
      likeCount: meta.likes ?? null, commentCount: meta.comments ?? null,
      shareCount: meta.reposts ?? null
    },
    createdAt: timestampAIso(meta.timestamp)
  }));
}

export async function tndYouTube(url, limit = 10) {
  if (!url) throw new Error('La URL de YouTube no puede estar vacía');
  const { resolve } = await getTnd();
  let r;
  try { r = await resolve(url); }
  catch (e) { throw new Error(`No se pudo resolver YouTube: ${String(e.message).slice(0, 120)}`); }
  const items = Array.isArray(r?.urls) ? r.urls : [];
  if (!items.length) throw new Error('No se encontraron medios en el video');
  const meta = r.meta || {};
  const author = normalizarAutor(meta.author);
  return items.slice(0, limit).map((it) => ({
    platform: 'youtube', title: meta.title || 'YouTube video',
    url: it.url, filename: it.filename || null, kind: it.type || 'video',
    mime: it.type === 'audio' ? 'audio/mp4' : 'video/mp4',
    thumb: meta.thumbnail || null, author,
    stats: {
      likeCount: meta.likes ?? null, commentCount: meta.comments ?? null,
      viewCount: meta.views ?? null
    },
    description: meta.description || null,
    createdAt: timestampAIso(meta.timestamp)
  }));
}

export async function tndYouTubeAudio(url, limit = 10) {
  if (!url) throw new Error('La URL de YouTube no puede estar vacía');
  const { resolve } = await getTnd();
  let r;
  try { r = await resolve(url); }
  catch (e) { throw new Error(`No se pudo resolver YouTube: ${String(e.message).slice(0, 120)}`); }
  const items = Array.isArray(r?.urls) ? r.urls : [];
  const audio = items.filter((it) => it.type === 'audio');
  if (!audio.length) throw new Error('No se encontró audio separado en el video');
  const meta = r.meta || {};
  const author = normalizarAutor(meta.author);
  return audio.slice(0, limit).map((it) => ({
    platform: 'youtube', title: meta.title || 'YouTube audio',
    url: it.url, filename: it.filename || null, kind: 'audio', mime: 'audio/mp4',
    thumb: meta.thumbnail || null, author,
    stats: {
      likeCount: meta.likes ?? null, commentCount: meta.comments ?? null,
      viewCount: meta.views ?? null
    },
    description: meta.description || null,
    createdAt: timestampAIso(meta.timestamp)
  }));
}
