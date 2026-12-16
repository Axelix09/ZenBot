/*
 * © Created by AxelDev09 🔥
 * Port ESM del scraper de xazepysk de DK para ZenBot.
 */

let _scraperCache = null;
async function getScraper() {
  if (!_scraperCache) {
    const mod = await import('@xazepysk/scrapers');
    _scraperCache = new mod.Scraper();
  }
  return _scraperCache;
}

function normalizarAutor(a) {
  if (!a) return { name: null, handle: null, avatar: null, verified: null };
  return {
    name: a.name || null,
    handle: a.username || a.handle || null,
    avatar: a.avatar || null,
    verified: a.verified ?? null
  };
}

export async function xazTikTok(url, limit = 10) {
  if (!url) throw new Error('La URL de TikTok no puede estar vacía');
  const scraper = await getScraper();
  let r;
  try { r = await scraper.Download.tiktok(url); }
  catch (e) { throw new Error(`No se pudo resolver TikTok: ${String(e.message).slice(0, 120)}`); }
  if (!r?.video) throw new Error('No se pudo obtener el video de TikTok');
  return [{
    platform: 'tiktok', title: r.title || 'TikTok video', description: r.title || null,
    url: r.video, videoSd: r.videoSd || null, watermark: r.watermark || null,
    thumb: r.cover || null, music: r.music || null, images: r.images || null,
    duration: r.duration ?? null, author: normalizarAutor(r.author),
    stats: r.stats || {}, id: r.id || null
  }].slice(0, limit);
}

export async function xazTwitter(url, limit = 10) {
  if (!url) throw new Error('La URL de Twitter/X no puede estar vacía');
  const scraper = await getScraper();
  let r;
  try { r = await scraper.Download.twitter(url); }
  catch (e) { throw new Error(`No se pudo resolver Twitter/X: ${String(e.message).slice(0, 120)}`); }
  const media = Array.isArray(r?.media) ? r.media : [];
  if (!media.length) throw new Error('No se encontraron medios en el tweet');
  const titulo = (r.text || 'Tweet').slice(0, 100);
  return media.slice(0, limit).map((m) => ({
    platform: 'twitter', title: titulo, description: r.text || null, url: m.url,
    kind: m.type || 'video', author: normalizarAutor(r.author),
    stats: r.stats || {}, created: r.created || null, id: r.id || null
  }));
}

export async function xazInstagram(url, limit = 10) {
  if (!url) throw new Error('La URL de Instagram no puede estar vacía');
  const scraper = await getScraper();
  let r;
  try { r = await scraper.Download.instagram(url); }
  catch (e) { throw new Error(`No se pudo resolver Instagram: ${String(e.message).slice(0, 120)}`); }
  const items = Array.isArray(r?.items) ? r.items : [];
  if (!items.length) throw new Error('No se encontraron medios en el post');
  return items.slice(0, limit).map((it) => ({
    platform: 'instagram', title: `Instagram ${it.type || 'media'}`,
    url: it.url, filename: it.filename || null, kind: it.type || 'video',
    pageUrl: r.url || null
  }));
}

export async function xazFacebook(url, limit = 10) {
  if (!url) throw new Error('La URL de Facebook no puede estar vacía');
  const scraper = await getScraper();
  let r;
  try { r = await scraper.Download.facebook(url); }
  catch (e) { throw new Error(`No se pudo resolver Facebook: ${String(e.message).slice(0, 120)}`); }
  if (!r?.hd && !r?.sd && !r?.video) throw new Error('No se encontró video en el enlace');
  return [{
    platform: 'facebook', title: 'Facebook video',
    url: r.hd || r.video || r.sd, hd: r.hd || null, sd: r.sd || null,
    video: r.video || null, pageUrl: r.url || null
  }].slice(0, limit);
}

export async function xazSpotify(url, limit = 10) {
  if (!url) throw new Error('La URL de Spotify no puede estar vacía');
  const scraper = await getScraper();
  let r;
  try { r = await scraper.Download.spotify(url); }
  catch (e) { throw new Error(`No se pudo resolver Spotify: ${String(e.message).slice(0, 120)}`); }
  if (!r?.title) throw new Error('No se encontró el track de Spotify');
  return [{
    platform: 'spotify', type: r.type || 'track', id: r.id || null,
    title: r.title, artists: r.artists || [],
    durationMs: r.duration ?? null,
    durationSec: r.duration ? Math.round(r.duration / 1000) : null,
    release: r.release || null, explicit: r.explicit ?? null,
    thumb: r.cover || null, preview: r.preview || null,
    url: null, pageUrl: r.url || null
  }].slice(0, limit);
}

export async function xazSoundCloud(url, limit = 10) {
  if (!url) throw new Error('La URL de SoundCloud no puede estar vacía');
  const scraper = await getScraper();
  let r;
  try { r = await scraper.Download.soundcloud(url); }
  catch (e) { throw new Error(`No se pudo resolver SoundCloud: ${String(e.message).slice(0, 120)}`); }
  if (!r) throw new Error('No se pudo obtener el track de SoundCloud');
  return [{
    platform: 'soundcloud', title: r.title || 'SoundCloud track',
    description: r.description || null,
    url: r.stream || r.hls, stream: r.stream || null, hls: r.hls || null,
    thumb: r.artwork || null, durationMs: r.duration ?? null,
    durationSec: r.duration ? Math.round(r.duration / 1000) : null,
    genre: r.genre || null, author: normalizarAutor(r.author),
    stats: { plays: r.plays ?? null, likes: r.likes ?? null, reposts: r.reposts ?? null },
    created: r.created || null, id: r.id || null, pageUrl: r.url || null
  }].slice(0, limit);
}

export async function xazMediaFire(url, limit = 10) {
  if (!url) throw new Error('La URL de MediaFire no puede estar vacía');
  const scraper = await getScraper();
  let r;
  try { r = await scraper.Download.mediafire(url); }
  catch (e) { throw new Error(`No se pudo resolver MediaFire: ${String(e.message).slice(0, 120)}`); }
  if (!r?.link) throw new Error('No se pudo resolver el enlace de MediaFire');
  return [{
    platform: 'mediafire', title: r.name || 'MediaFire file',
    url: r.link, size: r.size || null
  }].slice(0, limit);
}
