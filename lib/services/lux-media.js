import { asArray, firstUrl, isUrl } from './lux-helpers.js';
import { lux } from './lux-client.js';

export async function deezerSearchViaLux(query) {
  return asArray(await lux('/api/search/deezer', { query }));
}

export async function deezerDownloadViaLux(idOrUrl) {
  const value = String(idOrUrl);
  const data = await lux('/api/deezer', { query: /^https?:/i.test(value) ? value : `https://www.deezer.com/track/${value}` });
  const url = firstUrl(data?.download, data?.url, data?.link);
  if (!url) throw new Error('LuxInfinity no devolvió el audio de Deezer');
  return { url, title: data.title || 'Deezer', artist: data.artist || null };
}

export async function an1SearchViaLux(query, limit = 1) {
  const results = asArray(await lux('/api/an1/search', { query }));
  return results.slice(0, limit);
}

export async function an1DownloadViaLux(url) {
  const data = await lux('/api/an1/download', { query: url });
  return {
    ...data,
    title: data.title || data.name || 'AN1',
    version: data.version || null,
    size: data.size || null,
    downloadUrl: firstUrl(data.downloadUrl, data.download, data.url)
  };
}

export async function aptoideSearchViaLux(query, limit = 5) {
  return asArray(await lux('/api/aptoide/search', { query })).slice(0, limit);
}

export async function aptoideInfoViaLux(pkg) {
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

export async function tiktokSearchViaLux(query, limit = 4) {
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

export async function tiktokStalkViaLux(username) {
  return lux('/api/tools/stalk/tiktok', { username });
}

export async function giphySearchViaLux(query) {
  const results = asArray(await lux('/api/search/giphy', { query }));
  return results.map((item) => ({
    image: firstUrl(item.gif, item.preview, item.image),
    video: firstUrl(item.mp4, item.video),
    title: item.title || ''
  })).filter((item) => item.image);
}

export async function lyricsSearchViaLux(query) {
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
