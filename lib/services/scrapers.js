import { statSync } from 'node:fs';
import axios from 'axios';
import * as cheerio from 'cheerio';
import { downloadToRuntimeFile } from '../runtime/download-file.js';

import { igDownload as igDownloadLocal, igReelDownload } from '../scraping/instagram.js';
import { tiktokDownload as tiktokDownloadLocal, snaptikDownload } from '../scraping/tiktok.js';
import { twtDownload } from '../scraping/twitter.js';
import { fgetDownload } from '../scraping/facebook.js';
import { threadsDownload as threadsDownloadLocal } from '../scraping/threads.js';
import { an1Search as an1SearchLocal, an1Download as an1DownloadLocal } from '../scraping/an1.js';
import { deezerSearch as deezerSearchLocal, deezerDownload as deezerDownloadLocal } from '../scraping/deezer.js';
import { mediafireInfo as mediafireInfoLocal } from '../scraping/mediafire.js';
import { gdriveInfo as gdriveInfoLocal } from '../scraping/gdrive.js';
import { pinsearch, pinvid as pinvidSearch } from '../scraping/pinterest.js';
import { youtubeDownload, ytdlpInfoUrl } from '../scraping/youtube.js';
import { socialDl as dkSocialDl, facebookDl as dkFacebookDl, instagramDl as dkInstagramDl, tiktokDl as dkTiktokDl, twitterDl as dkTwitterDl, threadsDl as dkThreadsDl } from '../scraping/dk/social.js';
import { xazSoundCloud as dkSoundCloud, xazTikTok as dkXazTikTok, xazFacebook as dkXazFacebook, xazInstagram as dkXazInstagram, xazTwitter as dkXazTwitter, xazSpotify as dkXazSpotify, xazMediaFire as dkXazMediaFire } from '../scraping/dk/xazepysk.js';
import { spotifyDlDownload as dkSpotifyDlDownload } from '../scraping/dk/spotifydl.js';
import { spotifySearch as dkSpotifySearch } from '../scraping/dk/spotifyserch.js';
import { mediafireDownload as dkMediafireDownload } from '../scraping/dk/mediafire.js';
import { pinsearch as dkPinsearch, pinvid as dkPinvid, pinimg as dkPinimg } from '../scraping/dk/pinterestsearch.js';
import { stickerSearch as dkStickerSearch } from '../scraping/dk/stickersearch.js';
import { tndInstagram, tndTwitter, tndYouTube, tndYouTubeAudio } from '../scraping/dk/totallynotdavid.js';
import { ytsearch, giphy, getLyrics } from '../scraping/extras.js';
import { shazamSearch, shazamCharts, shazamTrack, shazamRecognize, shazamRecognizeVideo } from '../scraping/shazam.js';
import { soundcloudDownload } from '../scraping/soundcloud.js';
import {
  rule34Random, phSearch, phDownload, xnxxSearch, xnxxDownload,
  xvideosSearch, xvideosDownload, xhamsterSearch, xhamsterDownload,
  nhSearch, nhGallery
} from '../scraping/nsfw-sites.js';
import {
  instagramStalk, tiktokStalk as tiktokStalkLocal, twitterStalk, threadsStalk,
  youtubeStalk, kickStalk, minecraftStalk, npmStalk, pinterestStalk, robloxStalk,
  snapchatStalk, telegramStalk, twitchStalk, whatsappChannelStalk
} from '../scraping/stalking.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const asArray = (value) => (Array.isArray(value) ? value : value == null ? [] : [value]);
const isUrl = (value) => typeof value === 'string' && /^https?:\/\//i.test(value);
const firstUrl = (...values) => values.flat().find(isUrl) || null;

export const extractVideoId = (input) => {
  if (!input) return null;
  const match = String(input).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/))([a-zA-Z0-9_-]{11})/i);
  if (match) return match[1];
  return /^[a-zA-Z0-9_-]{11}$/.test(String(input).trim()) ? String(input).trim() : null;
};

export const luxBase = '';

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

export async function youtubeMedia(query, { type = 'video', quality } = {}) {
  const data = await youtubeDownload(query, type === 'audio' ? 'audio' : 'video', quality || 'best');
  const url = firstUrl(data?.url, data?.download, data?.direct);
  if (!url && !data?.filePath) throw new Error('YouTube no devolvió el enlace de descarga');
  return {
    url: url || null,
    filePath: data.filePath || null,
    tempDir: data.tempDir || null,
    title: data.title || 'YouTube Media',
    duration: data.duration || '-',
    thumbnail: data.thumb || null,
    quality: data.quality || null,
    extension: data.ext || (type === 'audio' ? 'm4a' : 'mp4'),
    mime: data.mime || null,
    source: data.source || null
  };
}

export async function youtubeSearch(query) {
  const id = extractVideoId(query);
  if (id) {
    const data = await youtubeDownload(`https://youtu.be/${id}`, 'video');
    return {
      id,
      title: data.title || 'YouTube Media',
      duration: textoDuracion(data.duration),
      thumbnail: data.thumb || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      channel: data.author || 'YouTube'
    };
  }

  const results = await asArray(await ytsearch(query, 1));
  const first = results[0];
  if (!first) throw new Error('sin_resultados');
  const found = extractVideoId(first.url) || first.id;
  return {
    id: found,
    title: first.title || 'YouTube Media',
    duration: textoDuracion(first.duration),
    thumbnail: first.thumb || first.thumbnail || `https://i.ytimg.com/vi/${found}/hqdefault.jpg`,
    channel: first.author?.name || first.author || 'YouTube'
  };
}

export async function igStalk(input) {
  const data = await instagramStalk(input);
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

export async function tiktokDownload(url) {
  try {
    const items = await dkTiktokDl(url, 1);
    const item = items[0];
    if (item?.url) {
      return {
        title: item.title || 'TikTok Media',
        images: asArray(item.images).filter(isUrl),
        music: item.audio || null,
        videoUrl: item.url,
        source: 'dk-social'
      };
    }
  } catch (dkError) {
    console.warn(`[tiktok] DK social falló; uso TikTok local: ${dkError?.message || dkError}`);
  }
  const data = await tiktokDownloadLocal(url);
  const download = data.download || {};
  const images = asArray(data.images).filter(isUrl);
  const videoUrl = firstUrl(download.hd, download.hdApi, download.sd, data.video, data.videoUrl, data.play);
  if (!videoUrl && !images.length) throw new Error('No encontré media en ese TikTok');
  return { title: data.title || data.description || 'TikTok Media', images, music: data.music || null, videoUrl };
}

export async function instagramDownload(url) {
  try {
    const items = (await dkInstagramDl(url, 10)).map((item) => ({
      type: item.kind === 'video' ? 'video' : 'image',
      url: firstUrl(item.url),
      quality: 'HD'
    })).filter((item) => item.url);
    if (items.length) return { type: /\/reel\//i.test(url) ? 'reel' : 'post', items, source: 'dk-social' };
  } catch (dkError) {
    console.warn(`[instagram] DK social falló; uso Instagram local: ${dkError?.message || dkError}`);
  }
  const data = await igDownloadLocal(url);
  const items = asArray(data?.items).map((item) => ({
    type: item.type === 'video' ? 'video' : 'image',
    url: firstUrl(item.url, item.link, item.src),
    quality: item.quality || 'HD'
  })).filter((item) => item.url);
  if (!items.length) throw new Error('No encontré media en ese enlace de Instagram');
  return { type: /\/reel\//i.test(url) ? 'reel' : 'post', items };
}

export async function twitterDownload(url) {
  try {
    const items = await dkTwitterDl(url, 10);
    const videos = items.filter((item) => item.kind === 'video' || item.kind === 'gif');
    const images = items.filter((item) => item.kind === 'image').map((item) => item.url).filter(isUrl);
    const hd = firstUrl(videos[0]?.url);
    const sd = firstUrl(videos[videos.length - 1]?.url);
    if (hd || sd || images.length) {
      return {
        type: hd || sd ? 'video' : 'image',
        hd,
        sd,
        images,
        audio: firstUrl(items.find((item) => item.kind === 'audio')?.url),
        videoId: String(url).match(/status(?:es)?\/(\d+)/i)?.[1] || null,
        source: 'dk-social'
      };
    }
  } catch (dkError) {
    console.warn(`[twitter] DK social falló; uso Twitter local: ${dkError?.message || dkError}`);
  }
  const data = await twtDownload(url);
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
  try {
    const items = await dkFacebookDl(url, 10);
    const downloads = items.map((item) => ({
      type: item.kind === 'audio' ? 'audio' : 'video',
      url: firstUrl(item.url),
      quality: item.kind || 'HD'
    })).filter((item) => item.url);
    if (downloads.length) {
      return {
        title: items[0]?.title || 'Facebook Video',
        downloads,
        referer: null,
        source: 'dk-social'
      };
    }
  } catch (dkError) {
    console.warn(`[facebook] DK social falló; uso Facebook local: ${dkError?.message || dkError}`);
  }
  const data = await fgetDownload(url);
  const downloads = asArray(data.downloads)
    .map((item) => ({ ...item, url: firstUrl(item?.url, item?.link) }))
    .filter((item) => item.url);
  if (!downloads.length) throw new Error('No encontré el video de Facebook');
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

export async function threadsDownload(url) {
  try {
    const items = await dkThreadsDl(url, 10);
    const videos = items.filter((item) => item.kind === 'video');
    const hd = firstUrl(videos[0]?.url);
    const sd = firstUrl(videos[videos.length - 1]?.url);
    const images = items.filter((item) => item.kind === 'image').map((item) => item.url).filter(isUrl);
    if (hd || sd || images.length) {
      return { type: hd || sd ? 'video' : 'image', hd, sd, images, videoId: String(url).match(/\/post\/([A-Za-z0-9_-]+)/)?.[1] || null, source: 'dk-social' };
    }
  } catch (dkError) {
    console.warn(`[threads] DK social falló; uso Threads local: ${dkError?.message || dkError}`);
  }
  const data = await threadsDownloadLocal(url);
  const videos = asArray(data.videos);
  const hd = firstUrl(data.hd, data.video, videos[0]?.url);
  const sd = firstUrl(data.sd, videos[videos.length - 1]?.url);
  const images = [data.image, ...asArray(data.images)].map((item) => (typeof item === 'string' ? item : item?.url)).filter(isUrl);
  if (!hd && !sd && !images.length) throw new Error('No encontré media en ese post');
  return { type: hd || sd ? 'video' : 'image', hd, sd, images, videoId: data.videoId || null };
}

export async function pinterestDownload(url) {
  if (/pinterest\.com\/pin\/|pin\.it\//i.test(String(url))) {
    throw new Error('Pinterest ya no muestra pins individuales sin sesión. Probá con una búsqueda.');
  }
  const items = await pinsearch(url, 1);
  const first = items[0];
  if (!first?.url) throw new Error('Pinterest no encontró media en ese pin');
  return { title: first.title || url, video: null, image: first.url, type: first.tipo === 'video' ? 'video' : 'image' };
}

export async function pinvidDownload(query) {
  const videos = await pinvidSearch(query, 5);
  return videos;
}

export async function gdriveInfo(url) {
  const data = await gdriveInfoLocal(url);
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

export async function mediafireInfo(url) {
  let data;
  try {
    data = await dkMediafireDownload(url);
  } catch (dkError) {
    console.warn(`[mediafire] DK falló; uso MediaFire local: ${dkError?.message || dkError}`);
    data = await mediafireInfoLocal(url);
  }
  const name = data.name || data.fileName || data.filename || 'Archivo de MediaFire';
  const extension = name.includes('.') ? name.split('.').pop().toLowerCase() : 'bin';
  const download = firstUrl(data.downloadUrl, data.download, data.link, data.url);
  if (!download) throw new Error('MediaFire no devolvió el enlace de descarga');
  return {
    name,
    size: Number(String(data.size || '').replace(/[^\d.]/g, '')) || data.size || 0,
    uploaded: data.uploaded || data.uploadDate || null,
    extension: /^[a-z0-9]{1,8}$/.test(extension) ? extension : 'bin',
    download,
    downloadUrl: download
  };
}

export async function deezerSearch(query, limit = 10) {
  const tracks = await deezerSearchLocal(query, limit);
  return asArray(tracks).slice(0, limit).map((t) => ({
    id: t.id,
    title: t.title,
    artist: { name: t.artist?.name || t.artist },
    album: { title: t.album?.title || t.album },
    duration: t.duration,
    cover: t.album?.cover_xl || t.album?.cover || t.cover || null,
    preview: t.preview || null
  }));
}

export async function deezerDownload(trackId) {
  const audio = await deezerDownloadLocal(trackId);
  return { buffer: audio.buffer, size: audio.size, mimeType: audio.mimeType, ext: audio.ext };
}

export async function an1Search(query, limit = 10) {
  return asArray(await an1SearchLocal(query, limit)).slice(0, limit);
}

export async function an1Download(url) {
  const data = await an1DownloadLocal(url);
  return {
    ...data,
    title: data.title || data.name || 'AN1',
    version: data.version || null,
    size: data.size || null,
    downloadUrl: firstUrl(data.downloadUrl, data.download, data.url)
  };
}

const APTOIDE = 'https://ws75.aptoide.com/api/7';

const tamano = (app) => {
  const bytes = Number(app?.file?.filesize || app?.files?.size || app?.size || 0);
  if (!bytes) return null;
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(2)} MB` : `${(bytes / 1024).toFixed(1)} KB`;
};

async function aptoideSearch(query, limit = 5) {
  const { data } = await axios.get(`${APTOIDE}/apps/search`, {
    params: { query: String(query || '').trim(), limit },
    headers: { 'User-Agent': UA },
    timeout: 15000,
    validateStatus: () => true
  });
  const lista = data?.datalist?.list || [];
  if (!lista.length) throw new Error('Sin resultados en Aptoide');
  return lista.map((app) => ({
    id: app.package,
    title: app.name,
    developer: app.developer?.name || '',
    version: app.file?.vername || null,
    size: tamano(app),
    thumb: app.icon || null,
    updated: app.updated || '',
    download: app.file?.path || null
  }));
}

async function aptoideInfo(input) {
  let pkg = String(input || '').trim();
  if (/^https?:/i.test(pkg)) pkg = pkg.split('/').filter(Boolean).pop().split('?')[0];
  if (!pkg.includes('.')) {
    const found = await aptoideSearch(pkg, 1);
    pkg = found[0].id;
  }
  const { data } = await axios.get(`${APTOIDE}/app/get`, {
    params: { package_name: pkg },
    headers: { 'User-Agent': UA },
    timeout: 15000,
    validateStatus: () => true
  });
  const app = data?.nodes?.meta?.data || data?.datalist?.list?.[0];
  if (!app) throw new Error('Aplicación no encontrada en Aptoide');
  return {
    id: app.package,
    title: app.name,
    developer: app.developer?.name || '',
    version: app.file?.vername || null,
    size: tamano(app),
    thumb: app.icon || null,
    download: app.file?.path || null
  };
}

export async function aptoideSearchApp(query, limit = 5) {
  return asArray(await aptoideSearch(query, limit)).slice(0, limit);
}

export async function aptoideInfoApp(pkg) {
  const data = await aptoideInfo(pkg);
  return {
    ...data,
    title: data.title || data.name || pkg,
    package: data.package || data.id || pkg,
    size: data.size || null,
    version: data.version || null,
    downloadUrl: firstUrl(data.downloadUrl, data.download, data.url)
  };
}

export async function apkSearch(query, limit = 5) {
  const items = await aptoideSearch(query, limit);
  return asArray(items).slice(0, limit).map((item) => ({
    pkg: item.id || item.pkg,
    name: item.title || item.name,
    developer: item.developer || '',
    icon: item.thumb || item.icon || null,
    date: item.updated || '',
    dlUrl: null
  }));
}

export async function apkInfo(pkg) {
  const item = await aptoideInfo(pkg);
  if (!item?.download) throw new Error('Aptoide no devolvió el APK');
  return {
    name: item.title,
    developer: item.developer || '',
    version: item.version || null,
    size: item.size || null,
    icon: item.thumb || null,
    download: item.download
  };
}

export async function tiktokSearch(query, limit = 4) {
  const { data } = await axios.post('https://www.tikwm.com/api/feed/search',
    new URLSearchParams({ keywords: String(query || '').trim(), count: String(Math.min(Math.max(Number(limit) || 4, 1), 20)), cursor: '0', web: '1' }),
    { headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, timeout: 15000, validateStatus: () => true }
  );
  const results = asArray(data?.data?.videos);
  if (!results.length) throw new Error('Sin resultados en TikTok');
  return results.slice(0, limit).map((item) => ({
    url: firstUrl(item.play, item.hdplay) || (item.video_id ? `https://www.tiktok.com/@${item.author?.unique_id || ''}/video/${item.video_id}` : ''),
    title: item.title || 'Sin descripción',
    author: item.author?.nickname || item.author?.unique_id || 'TikTok User',
    duration: item.duration || 0,
    plays: item.play_count || 0,
    images: asArray(item.images).filter(isUrl)
  })).filter((item) => item.url);
}

export async function tiktokStalk(username) {
  return tiktokStalkLocal(username);
}

export async function giphySearch(query) {
  const results = await giphy(query, 10);
  return asArray(results).map((item) => ({
    image: firstUrl(item.gif, item.preview, item.image),
    video: firstUrl(item.mp4, item.video),
    title: item.title || ''
  })).filter((item) => item.image);
}

export async function lyricsSearch(query) {
  const data = await getLyrics(query);
  return { title: data.title || query, artist: data.artist || '', lyrics: data.lyrics, image: null };
}

const UA_IMG = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

async function imageSearchLocal(query, limit = 10) {
  let urls = [];
  try {
    const { data } = await axios.get(`https://www.google.com/search?q=${encodeURIComponent(query)}&tbm=isch`, {
      headers: { 'user-agent': UA_IMG },
      timeout: 15000
    });
    urls = [...data.matchAll(/"ou":"(.*?)"/g)].map((match) => match[1]);
  } catch {
    urls = [];
  }

  if (!urls.length) {
    const { data } = await axios.get(`https://www.bing.com/images/search?q=${encodeURIComponent(query)}`, {
      headers: { 'user-agent': UA_IMG },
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

export async function imageSearch(query, limit = 10) {
  return imageSearchLocal(query, limit);
}

export async function wallpaperSearch(query) {
  const results = await imageSearchLocal(`${query} wallpaper 4k fondo de pantalla`, 12);
  return results.map((item) => ({ image: item.image, title: query }));
}

export async function gdriveDownload(url, { maxBytes } = {}) {
  const info = await gdriveInfo(url);
  if (!info.file.url) throw new Error('Google Drive no devolvió el enlace de descarga');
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
  const videos = await pinvidDownload(url);
  return videos.map((item) => ({ video: item.video, image: null, title: url }));
};

const NSFW_TAGS = {
  anal: 'anal',
  ass: 'ass',
  blowjob: 'blowjob',
  boobs: 'boobs',
  cum: 'cum',
  fuck: 'sex',
  gangbang: 'gangbang',
  grils: 'girl',
  nekonsfw: 'neko',
  pussylick: 'pussy',
  solo: 'solo',
  yuri: 'yuri'
};

export async function nsfwMedia(endpoint) {
  const item = await rule34Random(NSFW_TAGS[String(endpoint || '').toLowerCase()] || null);
  const url = firstUrl(item?.file_url, item?.url, item?.full);
  if (!url) throw new Error('sin_media');
  return url;
}

const SEARCHERS = {
  pornhub: phSearch,
  xnxx: xnxxSearch,
  xvideos: xvideosSearch,
  xhamster: xhamsterSearch
};

export async function nsfwSearch(site, query) {
  const run = SEARCHERS[String(site || '').toLowerCase()];
  if (!run) throw new Error('sitio no disponible');
  const results = await run(query, 10);
  return asArray(results).map((item) => ({
    title: item.title || item.name || '',
    url: item.url || item.link || '',
    duration: item.duration || '-',
    views: item.views || '',
    uploader: item.uploader || item.author || '',
    thumb: item.thumb || item.thumbnail || ''
  })).filter((item) => item.url);
}

const DOWNLOADERS = {
  pornhub: phDownload,
  xnxx: xnxxDownload,
  xvideos: xvideosDownload,
  xhamster: xhamsterDownload
};

const fuentesDe = (data) => {
  const list = [];
  const push = (url, quality) => {
    if (isUrl(url) && !list.some((x) => x.url === url)) list.push({ url, quality });
  };

  for (const [key, value] of Object.entries(data?.download || {})) {
    if (typeof value === 'string') push(value, key === 'high' ? 'HD' : key === 'low' ? 'SD' : key.toUpperCase());
    else if (value && typeof value === 'object') push(firstUrl(value.url, value.link), value.quality || key);
  }

  for (const item of asArray(data?.sources)) {
    push(firstUrl(item?.url, item?.link), item?.quality || 'video');
  }

  push(firstUrl(data?.hd, data?.high, data?.url), 'HD');
  push(firstUrl(data?.sd, data?.low), 'SD');
  push(data?.hls, 'HLS');

  if (!list.length) {
    for (const item of asArray(data?.formats).concat(asArray(data?.links))) {
      push(firstUrl(item?.url, item?.link), item?.quality || 'video');
    }
  }
  return list;
};

export async function nsfwDownload(site, url) {
  const run = DOWNLOADERS[String(site || '').toLowerCase()];
  if (!run) throw new Error('sitio no disponible');
  const data = await run(url);
  const fuentes = fuentesDe(data);
  if (!fuentes.length) throw new Error('No se encontraron fuentes de video');
  return { title: data.title || 'Video', thumb: firstUrl(data.thumb, data.thumbnail), sources: fuentes, url: fuentes[0].url };
}

export async function siteVideo(site, url) {
  const data = await nsfwDownload(site, url);
  const high = data.sources.find((s) => /HLS|HD|1080|720/i.test(String(s.quality))) || data.sources[0];
  const low = data.sources.find((s) => s !== high) || null;
  return {
    title: data.title,
    thumb: data.thumb,
    download: {
      high: high ? { url: high.url, quality: high.quality } : null,
      low: low ? { url: low.url, quality: low.quality } : null,
      hls: data.sources.find((s) => /HLS/i.test(String(s.quality))) || null
    }
  };
}

export async function nhentaiSearch(query) {
  return asArray(await nhSearch(query)).slice(0, 5);
}

export async function nhentaiGallery(id) {
  return nhGallery(id);
}

export async function soundcloudTrack(url) {
  try {
    const items = await dkSoundCloud(url, 1);
    const item = items[0];
    const streamUrl = firstUrl(item?.stream, item?.hls, item?.url);
    if (streamUrl) {
      return {
        url: streamUrl,
        download: streamUrl,
        title: item.title || 'SoundCloud',
        author: item.author?.name || 'Desconocido',
        duration: item.durationSec ? `${Math.floor(item.durationSec / 60)}:${String(item.durationSec % 60).padStart(2, '0')}` : '-',
        thumb: item.thumb || null,
        quality: 'MP3',
        ext: 'mp3',
        source: 'dk-xazepysk'
      };
    }
  } catch (dkError) {
    console.warn(`[soundcloud] DK falló; uso SoundCloud local: ${dkError?.message || dkError}`);
  }
  const data = await soundcloudDownload(url);
  if (!data?.url) throw new Error('SoundCloud no devolvió enlace de descarga');
  return data;
}

const STALKS = {
  ig: instagramStalk,
  instagram: instagramStalk,
  tiktok: tiktokStalkLocal,
  twitter: twitterStalk,
  x: twitterStalk,
  threads: threadsStalk,
  youtube: youtubeStalk,
  kick: kickStalk,
  minecraft: minecraftStalk,
  npm: npmStalk,
  pinterest: pinterestStalk,
  roblox: robloxStalk,
  snapchat: snapchatStalk,
  telegram: telegramStalk,
  twitch: twitchStalk,
  whatsapp: whatsappChannelStalk,
  github: async (query) => {
    const res = await fetch(`https://api.github.com/repos/${String(query || '').trim()}`, {
      headers: { 'User-Agent': UA, Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(20000)
    });
    const d = await res.json().catch(() => null);
    if (!res.ok || !d?.full_name) throw new Error(d?.message || 'Repositorio no encontrado.');
    return {
      fullName: d.full_name,
      description: d.description || '',
      language: d.language || '',
      license: d.license?.name || '',
      stars: d.stargazers_count ?? 0,
      forks: d.forks_count ?? 0,
      issues: d.open_issues_count ?? 0,
      url: d.html_url
    };
  }
};

export async function stalkProfile(endpoint, value) {
  const run = STALKS[String(endpoint || '').toLowerCase()];
  if (!run) throw new Error('el servicio no está disponible');
  return run(value);
}

export { ytdlpInfoUrl, ytsearch, snaptikDownload, igReelDownload, phSearch };
export { shazamSearch, shazamCharts, shazamTrack, shazamRecognize, shazamRecognizeVideo };
export {
  dkSocialDl, dkFacebookDl, dkInstagramDl, dkTiktokDl, dkTwitterDl, dkThreadsDl,
  dkSoundCloud, dkXazTikTok, dkXazFacebook, dkXazInstagram, dkXazTwitter, dkXazSpotify, dkXazMediaFire,
  dkSpotifyDlDownload, dkSpotifySearch, dkMediafireDownload, dkPinsearch, dkPinvid, dkPinimg,
  dkStickerSearch, tndInstagram, tndTwitter, tndYouTube, tndYouTubeAudio
};
