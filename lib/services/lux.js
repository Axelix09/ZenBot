import { statSync } from 'node:fs';
import axios from 'axios';
import { downloadToRuntimeFile } from '../runtime/download-file.js';
import * as cheerio from 'cheerio';
import { igDownload as igDownloadLocal, igStalk as igStalkLocal } from '../scraping/instagram.js';
import { tiktokDownload as tiktokDownloadLocal } from '../scraping/tiktok.js';
import { twtDownload as twtDownloadLocal } from '../scraping/twitter.js';
import { an1Search as an1SearchLocal, an1Download as an1DownloadLocal } from '../scraping/an1.js';
import { apkSearch as apkSearchLocal, apkInfo as apkInfoLocal } from '../scraping/apk.js';
import { deezerSearch as deezerSearchLocal, deezerDownload as deezerDownloadLocal } from '../scraping/deezer.js';
import { mediafireInfo as mediafireInfoLocal } from '../scraping/mediafire.js';
import { threadsDownload as threadsDownloadLocal } from '../scraping/threads.js';

const BASE = (process.env.LUX_API_URL || 'https://luxinfinity.vercel.app').replace(/\/+$/, '');

const http = axios.create({
  baseURL: BASE,
  timeout: 60000,
  headers: { Accept: 'application/json' }
});

export const luxBase = BASE;

export async function luxMedia(path, params = {}, { timeout = 60000 } = {}) {
  const url = new URL(path, BASE);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message || `LuxInfinity respondió ${response.status}`);
  }
  if (String(response.headers.get('content-type') || '').includes('application/json')) {
    throw new Error('LuxInfinity no devolvió un archivo');
  }
  return Buffer.from(await response.arrayBuffer());
}

export async function lux(path, params = {}) {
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

const asArray = (value) => (Array.isArray(value) ? value : value == null ? [] : [value]);
const isUrl = (value) => typeof value === 'string' && /^https?:\/\//i.test(value);
const firstUrl = (...values) => values.flat().find(isUrl) || null;

export const extractVideoId = (input) => {
  if (!input) return null;
  const match = String(input).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/))([a-zA-Z0-9_-]{11})/i);
  if (match) return match[1];
  return /^[a-zA-Z0-9_-]{11}$/.test(String(input).trim()) ? String(input).trim() : null;
};

async function youtubeMediaViaLux(query, { type = 'video', quality } = {}) {
  const data = await lux('/api/youtube', { query, type, ...(quality ? { quality } : {}) });
  const url = firstUrl(data?.selected?.url, data?.url, data?.download);
  if (!url) throw new Error('LuxInfinity no devolvió el enlace de YouTube');
  const media = data?.media || {};
  return {
    url,
    title: media.title || 'YouTube Media',
    duration: media.duration || '-',
    thumbnail: media.thumbnail || null,
    quality: media.quality || null,
    extension: media.extension || (type === 'audio' ? 'm4a' : 'mp4')
  };
}

const textoDuracion = (valor) => {
  if (typeof valor === 'string' && valor.trim()) return valor.trim();
  if (valor && typeof valor === 'object') {
    const texto = String(valor.text || valor.timestamp || '').trim();
    if (texto) return texto;
    const segundos = Number(valor.seconds ?? valor.raw ?? 0);
    if (segundos > 0) {
      const h = Math.floor(segundos / 3600);
      const m = Math.floor((segundos % 3600) / 60);
      const s = Math.floor(segundos % 60);
      return h
        ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
        : `${m}:${String(s).padStart(2, '0')}`;
    }
  }
  return '-';
};

export async function youtubeSearch(query) {
  const id = extractVideoId(query);
  if (id) {
    const data = await lux('/api/youtube', { query: `https://youtu.be/${id}`, type: 'video' });
    const media = data?.media || {};
    return {
      id,
      title: media.title || 'YouTube Media',
      duration: textoDuracion(media.duration),
      thumbnail: media.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      channel: media.author || 'YouTube'
    };
  }

  const results = asArray(await lux('/api/search/youtube', { query, limit: 1 }));
  const first = results[0];
  if (!first) throw new Error('sin_resultados');
  const found = extractVideoId(first.url) || first.id;
  return {
    id: found,
    title: first.title || 'YouTube Media',
    duration: textoDuracion(first.duration),
    thumbnail: first.thumb || first.thumbnail || `https://i.ytimg.com/vi/${found}/hqdefault.jpg`,
    channel: first.author?.name || first.channel?.name || first.author || first.channel || 'YouTube'
  };
}

async function igStalkViaLux(username) {
  const data = await lux('/api/tools/stalk/ig', { username });
  if (!data?.username) throw new Error('sin_perfil');
  return {
    username: data.username,
    fullName: data.name || data.username,
    bio: data.bio || '',
    followers: data.followers ?? '?',
    following: data.following ?? '?',
    posts: data.posts ?? '?',
    isPrivate: Boolean(data.private),
    isVerified: Boolean(data.verified),
    avatar: data.avatar || '',
    url: data.url || `https://www.instagram.com/${data.username}/`
  };
}

async function tiktokDownloadViaLux(url) {
  const data = await lux('/api/tiktok', { url });
  const download = data.download || {};
  const downloads = asArray(data.downloads);
  const images = asArray(data.images).filter(isUrl);
  const videoUrl = firstUrl(download.hd, download.hdApi, download.sd,
    data.video, data.videoUrl, data.play, data.hd, data.url,
    downloads.filter((item) => !/audio|music|mp3/i.test(`${item?.type || ''} ${item?.url || ''}`)).map((item) => item?.url));
  const music = firstUrl(data.music, data.audio, data.mp3,
    downloads.filter((item) => /audio|music|mp3/i.test(`${item?.type || ''} ${item?.url || ''}`)).map((item) => item?.url));

  if (!videoUrl && !images.length) throw new Error('LuxInfinity no encontró media en ese TikTok');
  return { title: data.title || data.description || 'TikTok Media', images, music, videoUrl };
}

async function instagramDownloadViaLux(url) {
  const data = await lux('/api/ig', { url });
  const entries = Array.isArray(data)
    ? data
    : [].concat(asArray(data.items), asArray(data.media), asArray(data.downloads), asArray(data.formats), asArray(data.images));

  const items = [];
  if (isUrl(data?.video)) items.push({ type: 'video', url: data.video, quality: 'HD' });
  if (isUrl(data?.image)) items.push({ type: 'image', url: data.image, quality: 'HD' });

  for (const entry of entries) {
    const item = typeof entry === 'string' ? { url: entry } : entry;
    const mediaUrl = firstUrl(item?.url, item?.link, item?.src, item?.dl_url);
    if (!mediaUrl) continue;
    const type = /video|mp4|reel/i.test(`${item?.type || ''} ${mediaUrl}`) ? 'video' : 'image';
    items.push({ type, url: mediaUrl, quality: item?.quality || 'HD' });
  }

  const seen = new Set();
  const unique = items.filter((item) => !seen.has(item.url) && seen.add(item.url));
  if (!unique.length) throw new Error('LuxInfinity no encontró media en ese enlace de Instagram');
  return { type: /\/reel\//i.test(url) ? 'reel' : 'post', items: unique };
}

async function twitterDownloadViaLux(url) {
  const data = await lux('/api/twitter', { url });
  const videos = asArray(data.videos);
  const hd = firstUrl(data.hd, data.HD, videos[0]?.url);
  const sd = firstUrl(data.sd, data.SD, videos[videos.length - 1]?.url);
  const images = asArray(data.images).map((item) => (typeof item === 'string' ? item : item?.url)).filter(isUrl);

  if (!hd && !sd && !images.length) throw new Error('Ese tuit no tiene multimedia');
  return {
    type: hd || sd ? 'video' : 'image',
    hd,
    sd,
    images,
    audio: firstUrl(data.audio, data.mp3),
    videoId: data.videoId || String(url).match(/status(?:es)?\/(\d+)/i)?.[1] || null
  };
}

export async function facebookDownload(url) {
  const data = await lux('/api/facebook', { url });
  const downloads = asArray(data.downloads)
    .map((item) => ({ ...item, url: firstUrl(item?.url, item?.link) }))
    .filter((item) => item.url);

  if (!downloads.length) {
    const fallback = firstUrl(data.hd, data.HD, data.sd, data.video, data.url);
    if (!fallback) throw new Error('LuxInfinity no encontró el video de Facebook');
    downloads.push({ type: 'video', url: fallback, quality: data.hd ? 'HD' : 'SD' });
  }

  return {
    title: data.title || data.description || 'Facebook Video',
    downloads: downloads.map((item) => ({
      type: item.type || (/audio|mp3/i.test(`${item.quality || ''} ${item.url}`) ? 'audio' : 'video'),
      url: item.url,
      quality: item.quality || 'HD'
    })),
    referer: null
  };
}

async function threadsDownloadViaLux(url) {
  const data = await lux('/api/threads', { url });
  const videos = asArray(data.videos);
  const hd = firstUrl(data.hd, data.video, videos[0]?.url);
  const sd = firstUrl(data.sd, videos[videos.length - 1]?.url);
  const images = [data.image, ...asArray(data.images)].map((item) => (typeof item === 'string' ? item : item?.url)).filter(isUrl);

  if (!hd && !sd && !images.length) throw new Error('LuxInfinity no encontró media en ese post');
  return { type: hd || sd ? 'video' : 'image', hd, sd, images, videoId: data.videoId || null };
}

export async function pinterestDownload(url) {
  const data = await lux('/api/pinterest', { url });
  const videos = asArray(data.videos);
  const video = firstUrl(data.video, videos[0]?.url);
  const image = firstUrl(data.image, data.thumb, data.thumbnail);
  if (!video && !image) throw new Error('LuxInfinity no encontró media en ese pin');
  return { title: data.title || data.description || 'Pinterest', video, image, type: video ? 'video' : 'image' };
}

export async function gdriveInfo(url) {
  const data = await lux('/api/gdrive', { url });
  const name = data.name || data.fileName || 'Archivo de Drive';
  const contentType = data.mimetype || 'application/octet-stream';
  const extension = name.includes('.') ? name.split('.').pop().toLowerCase() : 'bin';
  return {
    name,
    file: {
      size: Number(data.sizeBytes || 0),
      contentType,
      extension: /^[a-z0-9]{1,8}$/.test(extension) ? extension : 'bin',
      url: firstUrl(data.downloadUrl, data.download)
    }
  };
}

async function mediafireInfoViaLux(url) {
  const data = await lux('/api/mediafire', { url });
  const name = data.name || data.fileName || data.filename || 'Archivo de MediaFire';
  const extension = name.includes('.') ? name.split('.').pop().toLowerCase() : 'bin';
  const download = firstUrl(data.downloadUrl, data.download, data.url);
  if (!download) throw new Error('LuxInfinity no devolvió el enlace de MediaFire');

  return {
    name,
    size: Number(data.sizeBytes || data.size || 0),
    uploaded: data.uploaded || data.uploadDate || null,
    extension: /^[a-z0-9]{1,8}$/.test(extension) ? extension : 'bin',
    download,
    downloadUrl: download
  };
}

async function deezerSearchViaLux(query) {
  return asArray(await lux('/api/search/deezer', { query }));
}

async function deezerDownloadViaLux(idOrUrl) {
  const value = String(idOrUrl);
  const data = await lux('/api/deezer', { query: /^https?:/i.test(value) ? value : `https://www.deezer.com/track/${value}` });
  const url = firstUrl(data?.download, data?.url, data?.link);
  if (!url) throw new Error('LuxInfinity no devolvió el audio de Deezer');
  return { url, title: data.title || 'Deezer', artist: data.artist || null };
}

async function an1SearchViaLux(query, limit = 1) {
  const results = asArray(await lux('/api/an1/search', { query }));
  return results.slice(0, limit);
}

async function an1DownloadViaLux(url) {
  const data = await lux('/api/an1/download', { query: url });
  return {
    ...data,
    title: data.title || data.name || 'AN1',
    version: data.version || null,
    size: data.size || null,
    downloadUrl: firstUrl(data.downloadUrl, data.download, data.url)
  };
}

async function aptoideSearchViaLux(query, limit = 5) {
  return asArray(await lux('/api/aptoide/search', { query })).slice(0, limit);
}

async function aptoideInfoViaLux(pkg) {
  const data = await lux('/api/aptoide/info', { query: pkg });
  return {
    ...data,
    title: data.title || data.name || pkg,
    package: data.package || data.id || pkg,
    size: data.size || null,
    version: data.version || null,
    downloadUrl: firstUrl(data.downloadUrl, data.download, data.url)
  };
}

async function tiktokSearchViaLux(query, limit = 4) {
  const results = asArray(await lux('/api/search/tiktok', { query }));
  return results.slice(0, limit).map((item) => ({
    url: firstUrl(item.url, item.link) || '',
    title: item.title || item.description || 'Sin descripción',
    author: item.author || item.uploader || item.username || 'TikTok User',
    duration: item.duration || 0,
    plays: item.plays || item.play_count || 0,
    images: asArray(item.images).filter(isUrl)
  })).filter((item) => item.url);
}

async function tiktokStalkViaLux(username) {
  return lux('/api/tools/stalk/tiktok', { username });
}

async function giphySearchViaLux(query) {
  const results = asArray(await lux('/api/search/giphy', { query }));
  return results.map((item) => ({
    image: firstUrl(item.gif, item.preview, item.image),
    video: firstUrl(item.mp4, item.video),
    title: item.title || ''
  })).filter((item) => item.image);
}

async function lyricsSearchViaLux(query) {
  const results = asArray(await lux('/api/tools/lyrics', { query }));
  const first = results.find((item) => item?.lyrics);
  if (!first) throw new Error('sin_letra');
  return { title: first.title || query, artist: first.artist || '', lyrics: first.lyrics, image: first.image || null };
}

export async function nsfwMedia(endpoint, params = {}) {
  const data = await lux(`/api/nsfw/${endpoint}`, params);
  const url = typeof data === 'string' ? data : firstUrl(data?.url, data?.video, data?.image, data?.file);
  if (!url) throw new Error('sin_media');
  return url;
}

export async function nsfwSearch(site, query) {
  return asArray(await lux(`/api/nsfw/${site}/search`, { query })).map((item) => ({
    title: item.title || item.name || '',
    url: item.url || item.link || '',
    duration: item.duration || '-',
    views: item.views || '',
    uploader: item.uploader || item.author || '',
    thumb: item.thumb || item.thumbnail || ''
  })).filter((item) => item.url);
}

export async function nsfwDownload(site, url) {
  const data = await lux(`/api/nsfw/${site}/download`, { url });
  const media = firstUrl(data?.url, data?.download, data?.video, data?.hd, data?.sd);
  if (!media) throw new Error('LuxInfinity no devolvió el video');
  return { url: media, title: data.title || 'Video', thumb: firstUrl(data.thumb, data.thumbnail) };
}

export async function siteVideo(site, url) {
  const data = await nsfwDownload(site, url);
  return { title: data.title, thumb: data.thumb, download: { high: { url: data.url, quality: 'HD' } } };
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';
const abbr = (value) => {
  const number = parseInt(String(value ?? '').replace(/\D/g, ''), 10) || 0;
  return number >= 1e9 ? `${(number / 1e9).toFixed(1).replace('.0', '')}B`
    : number >= 1e6 ? `${(number / 1e6).toFixed(1).replace('.0', '')}M`
      : number >= 1e3 ? `${(number / 1e3).toFixed(1).replace('.0', '')}K`
        : String(number);
};

async function tiktokStalkLocal(username) {
  const { data } = await axios.get(`https://www.tiktok.com/@${username}`, {
    headers: { 'User-Agent': UA },
    timeout: 20000
  });

  const script = cheerio.load(data)('#__UNIVERSAL_DATA_FOR_REHYDRATION__').html();
  if (!script) throw new Error('tiktok_sin_datos');

  const info = JSON.parse(script)?.__DEFAULT_SCOPE__?.['webapp.user-detail']?.userInfo;
  if (!info?.user) throw new Error('tiktok_sin_usuario');

  const { user, stats } = info;
  return {
    id: user.id || null,
    username: user.uniqueId || username,
    name: user.nickname || null,
    avatar: user.avatarLarger || null,
    bio: user.signature || null,
    verified: Boolean(user.verified),
    followers: abbr(stats?.followerCount),
    following: abbr(stats?.followingCount),
    likes: abbr(stats?.heart),
    videos: abbr(stats?.videoCount),
    friends: abbr(stats?.friendCount),
    url: `https://www.tiktok.com/@${username}`
  };
}

async function imageSearchLocal(query, limit = 10) {
  let urls = [];

  try {
    const { data } = await axios.get(`https://www.google.com/search?q=${encodeURIComponent(query)}&tbm=isch`, {
      headers: { 'user-agent': UA },
      timeout: 15000
    });
    urls = [...data.matchAll(/"ou":"(.*?)"/g)].map((match) => match[1]);
  } catch {
    urls = [];
  }

  if (!urls.length) {
    const { data } = await axios.get(`https://www.bing.com/images/search?q=${encodeURIComponent(query)}`, {
      headers: { 'user-agent': UA },
      timeout: 15000
    });
    const $ = cheerio.load(data);
    $('a.iusc').each((_, element) => {
      try {
        const parsed = JSON.parse($(element).attr('m') || '{}');
        if (parsed.murl) urls.push(parsed.murl);
      } catch {}
    });
  }

  return [...new Set(urls)]
    .filter((url) => /\.(jpe?g|png|webp)$/i.test(url))
    .slice(0, limit)
    .map((image) => ({ image, video: null, title: '' }));
}

async function wallpaperSearchLocal(query) {
  const results = await imageSearchLocal(`${query} wallpaper 4k fondo de pantalla`, 12);
  return results.map((item) => ({ image: item.image, title: query }));
}

async function lyricsSearchLocal(query) {
  const { data } = await axios.get(`https://genius.com/api/search/multi?per_page=5&q=${encodeURIComponent(query)}`, {
    headers: { accept: 'application/json', 'user-agent': UA },
    timeout: 20000
  });

  const hit = data?.response?.sections
    .flatMap((section) => section.hits || [])
    .map((entry) => entry?.result)
    .find((result) => result?.url && result?.title);
  if (!hit) throw new Error('genius_sin_letra');

  const html = await axios.get(hit.url, { headers: { 'user-agent': UA }, timeout: 20000 }).then((res) => res.data);
  const $ = cheerio.load(html);
  let lyrics = '';
  $('#lyrics-root div[data-lyrics-container="true"]').each((_, element) => {
    lyrics += cheerio.load(String($(element).html() || '').replace(/<br\s*\/?>/gi, '\n')).text().trim();
  });

  if (!lyrics.trim()) throw new Error('genius_sin_letra');
  return { title: hit.title, artist: hit.artist_names || '', lyrics: lyrics.trim(), image: hit.header_image_url || null };
}

const withBackup = (primary, backup) => async (...args) => {
  try {
    return await primary(...args);
  } catch (error) {
    if (!backup) throw error;
    try {
      return await backup(...args);
    } catch {
      throw error;
    }
  }
};

const tiktokDownloadViaTikwm = async (url) => {
  const data = await tiktokDownloadLocal(url);
  const download = data.download || {};
  const videoUrl = firstUrl(download.hd, download.hdApi, download.sd);
  const images = asArray(data.images).filter(isUrl);
  const music = firstUrl(data.music, data.musicPlay);
  if (!videoUrl && !images.length) throw new Error('tikwm no encontró media en ese TikTok');
  return { title: data.title || 'TikTok Media', images, music, videoUrl };
};

export const tiktokDownload = withBackup(tiktokDownloadViaLux, tiktokDownloadViaTikwm);
export const igStalk = withBackup(igStalkViaLux, igStalkLocal);
export const instagramDownload = withBackup(instagramDownloadViaLux, igDownloadLocal);
export const twitterDownload = withBackup(twitterDownloadViaLux, twtDownloadLocal);
export const tiktokSearch = withBackup(tiktokSearchViaLux);
export const tiktokStalk = withBackup(tiktokStalkViaLux, tiktokStalkLocal);
export const lyricsSearch = withBackup(lyricsSearchViaLux, lyricsSearchLocal);
export const imageSearch = withBackup(giphySearchViaLux, imageSearchLocal);
export const giphySearch = imageSearch;
export const wallpaperSearch = withBackup(
  (query) => lux('/api/search/pinterest', { query }).then((items) => asArray(items)
    .map((item) => ({ image: firstUrl(item.image, item.thumb, item.url), title: item.title || '' }))
    .filter((item) => item.image)),
  wallpaperSearchLocal
);
export const youtubeMedia = withBackup(youtubeMediaViaLux);

export const threadsDownload = withBackup(threadsDownloadViaLux, threadsDownloadLocal);

export const mediafireInfo = withBackup(mediafireInfoViaLux, async (url) => {
  const local = await mediafireInfoLocal(url);
  return { ...local, name: local.name || local.filename, download: local.download || local.link };
});

export const an1Search = withBackup(an1SearchViaLux, an1SearchLocal);
export const an1Download = withBackup(an1DownloadViaLux, an1DownloadLocal);
export const aptoideSearch = withBackup(aptoideSearchViaLux);
export const aptoideInfo = withBackup(aptoideInfoViaLux);

const toApp = (item) => ({
  pkg: item.id || item.pkg,
  name: item.title || item.name,
  developer: item.developer || '',
  icon: item.thumb || item.icon || null,
  date: item.updated || '',
  dlUrl: item.download || null
});

export const apkSearch = withBackup(
  (query, limit = 5) => lux('/api/aptoide/search', { query }).then((items) => asArray(items).slice(0, limit).map(toApp)),
  apkSearchLocal
);

export const apkInfo = withBackup(
  async (pkg) => {
    const item = await lux('/api/aptoide/info', { query: pkg });
    if (!item?.download) throw new Error('LuxInfinity no devolvió el APK');
    return {
      name: item.title,
      developer: item.developer || '',
      version: item.version || null,
      size: item.size || null,
      icon: item.thumb || null,
      download: item.download
    };
  },
  apkInfoLocal
);

const toTrack = (item) => ({
  id: item.id,
  title: item.title,
  artist: { name: item.artist },
  album: { title: item.album },
  duration: item.duration,
  cover: item.cover || item.coverHd || null,
  preview: item.preview || null
});

export const deezerSearch = withBackup(
  (query, limit = 10) => lux('/api/search/deezer', { query }).then((items) => asArray(items).slice(0, limit).map(toTrack)),
  deezerSearchLocal
);

export const deezerDownload = withBackup(
  async (trackId) => {
    const data = await lux('/api/deezer', { query: String(trackId) });
    const url = firstUrl(data.mp3, data.download, data.url);
    if (!url) throw new Error('LuxInfinity no devolvió el audio de Deezer');

    const { data: audio } = await http.get(url, { responseType: 'arraybuffer', timeout: 120000 });
    const buffer = Buffer.from(audio);
    return { buffer, size: buffer.length, mimeType: 'audio/mpeg', ext: 'mp3' };
  },
  deezerDownloadLocal
);

export const igDownload = instagramDownload;
export const twtDownload = twitterDownload;
export const fgetDownload = facebookDownload;
export async function gdriveDownload(url, { maxBytes } = {}) {
  const info = await gdriveInfo(url);
  if (!info.file.url) throw new Error('LuxInfinity no devolvió el enlace de Google Drive');
  if (maxBytes && info.file.size && info.file.size > maxBytes) return { tooLarge: true, size: info.file.size, name: info.name };

  const path = await downloadToRuntimeFile(info.file.url, {
    prefix: 'gdrive',
    extension: info.file.extension,
    timeout: 300000,
    minBytes: 100
  });

  return { path, size: statSync(path).size, contentType: info.file.contentType, name: info.name };
}
export const pinvid = async (url) => {
  const pin = await pinterestDownload(url);
  return pin.video ? [{ video: pin.video, image: pin.image, title: pin.title }] : [];
};

export default {
  tiktok: tiktokDownload,
  igdl: instagramDownload,
  twitter: twitterDownload,
  fbdl: facebookDownload,
  gdrive: gdriveInfo,
  ttsearch: tiktokSearch,
  ttstalk: tiktokStalk,
  gimage: giphySearch,
  lyrics: lyricsSearch,
  wallpaper: giphySearch
};
