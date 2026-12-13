/*
 * © Created by AxelDev09 🔥
 * GitHub: https://github.com/AxelDev09
 * Instagram: @axeldev09
 * Deja los créditos we 🗣️
 */

import axios from 'axios';
import * as cheerio from 'cheerio';

const UA = 'Mozilla/5.0 (Linux; Android 11; Redmi Note 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE_URL = 'https://igsnapinsta.com';
let _snapConfig = null;
let _snapConfigTime = 0;

function decodeUrl(value) {
  if (!value) return '';
  try {
    const decoded = Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    if (/^https?:\/\//i.test(decoded)) return decoded;
  } catch {}
  try {
    const decoded = decodeURIComponent(value);
    if (/^https?:\/\//i.test(decoded)) return decoded;
  } catch {}
  return value;
}

function detectType(url) {
  const path = new URL(url).pathname;
  if (/\/reel\//i.test(path)) return 'reel';
  if (/\/p\//i.test(path)) return 'post';
  if (/\/stories\//i.test(path)) return 'story';
  if (/\/tv\//i.test(path)) return 'video';
  if (/\/share\//i.test(path)) return 'post';
  if (path.replace(/\/$/, '').split('/').filter(Boolean).length === 1) return 'profile';
  return 'post';
}

function isInstagramUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && (parsed.hostname === 'instagram.com' || parsed.hostname.endsWith('.instagram.com'));
  } catch {
    return false;
  }
}

async function getSnapConfig(force = false) {
  if (!force && _snapConfig && Date.now() - _snapConfigTime < 4 * 60 * 1000) return _snapConfig;

  const { data, status, request } = await axios.get(`${BASE_URL}/es/`, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8' },
    timeout: 12000,
    maxRedirects: 5,
    validateStatus: () => true
  });

  if (status !== 200) throw new Error(`Snapinsta respondió HTTP ${status} al cargar la configuración.`);

  const html = String(data || '');
  const match = html.match(/var\s+KDNSD\s*=\s*(\{[^;]*\})\s*;/);
  if (!match) throw new Error('No se encontró la configuración AJAX de Snapinsta.');

  const config = JSON.parse(match[1]);
  if (!config.ajax_url || !config.nonce) throw new Error('La configuración AJAX de Snapinsta no contiene endpoint o nonce.');

  _snapConfig = {
    ajaxUrl: config.ajax_url,
    nonce: config.nonce,
    referer: request?.res?.responseUrl || `${BASE_URL}/home/es/`
  };
  _snapConfigTime = Date.now();
  return _snapConfig;
}

async function fetchFromEmbed(shortcode, isVideoExpected = false) {
  const botUAs = [
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'Twitterbot/1.0',
    'WhatsApp/2.23.1 A'
  ];

  for (const ua of botUAs) {
    try {
      const { data: html, status } = await axios.get(`https://www.instagram.com/p/${shortcode}/embed/captioned/`, {
        headers: { 'User-Agent': ua, 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
        timeout: 12000,
        maxRedirects: 5,
        validateStatus: () => true
      });
      if (status !== 200 || !html || String(html).length < 500) continue;

      const $ = cheerio.load(html);
      let videoUrl = $('video source').attr('src') || $('video').attr('src') || '';
      if (!videoUrl) {
        const match = String(html).match(/"video_url"\s*:\s*"([^"]+)"/i) || String(html).match(/video_url\\":\\"([^\"]+)"/i);
        if (match?.[1]) videoUrl = match[1].replace(/\\u0026/g, '&').replace(/\\/g, '');
      }

      const imageUrl = $('img.EmbeddedMediaImage').attr('src') || $('meta[property="og:image"]').attr('content') || '';
      const items = [];
      if (videoUrl) items.push({ type: 'video', url: videoUrl.replace(/&amp;/g, '&'), quality: 'HD', label: 'video' });
      else if (imageUrl && !isVideoExpected) items.push({ type: 'image', url: imageUrl.replace(/&amp;/g, '&'), quality: 'HD', label: 'image' });
      if (items.length) return items;
    } catch {}
  }

  return null;
}

function qualityFromText(text) {
  return text.match(/\b\d{3,4}\s*[x×]\s*\d{3,4}\s*p?\b/i)?.[0]?.replace(/\s+/g, '')
    || text.match(/\b\d+\s*kbps?\b/i)?.[0]?.replace(/\s+/g, '')
    || 'HD';
}

function addItem(items, seen, item) {
  const url = String(item.url || '').replace(/&amp;/g, '&').trim();
  if (!url || !/^https?:\/\//i.test(url)) return;
  if (seen.has(url)) {
    const existing = items.find(entry => entry.url === url);
    if (existing && existing.quality === 'HD' && item.quality && item.quality !== 'HD') existing.quality = item.quality;
    return;
  }
  seen.add(url);
  items.push({ ...item, url });
}

async function fetchFromIgSnap(targetUrl) {
  try {
    const config = await getSnapConfig();
    const { data, status } = await axios.post(
      config.ajaxUrl,
      new URLSearchParams({ action: 'kdnsd_get_video', social: 'instagram', url: targetUrl, nonce: config.nonce }),
      {
        headers: {
          'User-Agent': UA,
          'Accept': 'application/json, text/javascript, */*; q=0.01',
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'Referer': config.referer,
          'Origin': BASE_URL,
          'X-Requested-With': 'XMLHttpRequest'
        },
        timeout: 10000,
        validateStatus: () => true
      }
    );

    if (status !== 200 || !data?.success || !data?.data?.html) return null;

    const $ = cheerio.load(data.data.html);
    const items = [];
    const seen = new Set();
    const thumb = $('img[src]').first().attr('src') || $('img[data-src]').first().attr('data-src') || $('meta[property="og:image"]').attr('content') || '';

    $('source[src], video[src]').each((_, el) => {
      const src = $(el).attr('src');
      if (!src) return;
      const isVideo = /\.m3u8(?:[?#]|$)|\.mp4(?:[?#]|$)/i.test(src) || $(el).prop('tagName')?.toLowerCase() === 'source';
      addItem(items, seen, {
        type: isVideo ? 'video' : 'image',
        url: src,
        thumb,
        quality: 'HD',
        label: isVideo ? 'video' : 'image'
      });
    });

    $('a[href*="kdnsd/v1/download"]').each((_, el) => {
      const href = $(el).attr('href') || '';
      const text = $(el).text().trim().replace(/\s+/g, ' ');
      if (!href) return;
      let encoded = '';
      try { encoded = new URL(href, BASE_URL).searchParams.get('url') || ''; } catch {}
      const mediaUrl = decodeUrl(encoded);
      if (!/^https?:\/\//i.test(mediaUrl)) return;

      const isAudio = /audio/i.test(text) || /\.(?:m4a|mp3|aac)(?:[?#]|$)/i.test(mediaUrl);
      const isVideo = /video/i.test(text) || /\.(?:mp4|m3u8)(?:[?#]|$)/i.test(mediaUrl);
      const isImage = /image|photo/i.test(text) || /\.(?:jpe?g|png|webp)(?:[?#]|$)/i.test(mediaUrl);
      addItem(items, seen, {
        type: isAudio ? 'audio' : isVideo ? 'video' : isImage ? 'image' : 'video',
        url: mediaUrl,
        thumb,
        quality: qualityFromText(text),
        label: isAudio ? 'audio' : isVideo ? 'video' : isImage ? 'image' : text || 'media'
      });
    });

    return items.length ? items : null;
  } catch {
    return null;
  }
}

function formatResult(type, url, items) {
  const videos = items.filter(item => item.type === 'video');
  const audios = items.filter(item => item.type === 'audio');
  const score = item => {
    const match = item.quality?.match(/(\d{3,4})\s*[x×]\s*(\d{3,4})/i);
    return match ? Number(match[1]) * Number(match[2]) : 0;
  };
  const sortedVideos = [...videos].sort((a, b) => score(a) - score(b));
  const high = sortedVideos.at(-1) || null;
  const low = sortedVideos.length > 1 ? sortedVideos[0] : null;

  return {
    success: true,
    platform: 'instagram',
    type,
    url,
    title: null,
    thumb: items.find(item => item.thumb)?.thumb || null,
    duration: null,
    views: null,
    uploadDate: null,
    download: {
      low: low?.url || null,
      high: high?.url || null,
      hls: videos.find(item => /\.m3u8(?:[?#]|$)/i.test(item.url))?.url || null,
      audio: audios[0]?.url || null
    },
    items
  };
}

export async function igDownload(url) {
  if (typeof url !== 'string' || !isInstagramUrl(url)) {
    throw new Error('URL inválida. Debe ser un enlace HTTPS de Instagram.');
  }

  const parsed = new URL(url);
  const cleanUrl = `${parsed.origin}${parsed.pathname}`;
  const type = detectType(cleanUrl);
  const isVideoExpected = type === 'reel' || type === 'video';
  const match = cleanUrl.match(/\/(?:reel|p|tv)\/([A-Za-z0-9_-]+)/i);
  const shortcode = match?.[1] || null;

  if (shortcode) {
    const embedResult = await fetchFromEmbed(shortcode, isVideoExpected);
    if (embedResult?.length) return formatResult(type, cleanUrl, embedResult);
  }

  const snapResult = await fetchFromIgSnap(cleanUrl);
  if (snapResult?.length) return formatResult(type, cleanUrl, snapResult);

  throw new Error('No se pudo obtener el contenido. Verificá que la publicación o perfil sea público y que el enlace siga activo.');
}

export async function igReelDownload(url) {
  return igDownload(url);
}
export async function igStalk(input) {
  const username = input.replace(/https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/$/, '').replace('@', '').split('?')[0].trim();

  if (!username) {
    throw new Error('Usuario inválido.');
  }

  const UAs = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
  ];

  for (const ua of UAs) {
    try {
      const { data: html } = await axios.get(`https://www.instagram.com/${username}/`, {
        headers: {
          'User-Agent': ua,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Sec-Fetch-Dest': 'document',
          'Sec-Fetch-Mode': 'navigate',
          'Sec-Fetch-Site': 'none',
          'Sec-Fetch-User': '?1',
          'Upgrade-Insecure-Requests': '1'
        },
        timeout: 8000,
        validateStatus: () => true
      });

      const $ = cheerio.load(html);

      const meta = $('meta[property="og:description"]').attr('content') || '';
      const name = $('meta[property="og:title"]').attr('content') || '';
      const avatar = $('meta[property="og:image"]').attr('content') || '';

      if (!name && !meta) continue;

      const m = meta.match(/([\d,.KkMm]+)\s*Followers[,\s]+([\d,.KkMm]+)\s*Following[,\s]+([\d,.KkMm]+)\s*Posts?/i);

      const bioRaw = meta.replace(/[\d,.KkMm]+\s*Followers[^-–—]*[-–—]\s*/i, '').trim();
      const bioClean = bioRaw.replace(/^See Instagram photos and videos from .+/i, '').trim();

      const fullNameClean = name
        .replace(/\s*\(@?[^)]*\)\s*/g, '')
        .replace(/\s*[•·]\s*Instagram.*/i, '')
        .trim();

      const isVerified = html.includes('"is_verified":true') || html.includes('"verified":true') || html.includes('aria-label="Verified"');
      const isPrivate = html.includes('"is_private":true');

      return {
        username,
        fullName: fullNameClean || username,
        bio: bioClean || '',
        followers: m ? m[1] : '?',
        following: m ? m[2] : '?',
        posts: m ? m[3] : '?',
        isPrivate,
        isVerified,
        avatar,
        url: `https://www.instagram.com/${username}/`
      };
    } catch {}
  }

  throw new Error('No se pudo obtener información del perfil. Instagram puede estar bloqueando las peticiones.');
}
