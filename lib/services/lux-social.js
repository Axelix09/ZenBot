import { asArray, firstUrl, isUrl } from './lux-helpers.js';
import { lux } from './lux-client.js';

export async function igStalkViaLux(username) {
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

export async function tiktokDownloadViaLux(url) {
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

export async function instagramDownloadViaLux(url) {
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

export async function twitterDownloadViaLux(url) {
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

export async function threadsDownloadViaLux(url) {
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

export async function mediafireInfoViaLux(url) {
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
