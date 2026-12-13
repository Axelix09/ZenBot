import axios from 'axios';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const GIPHY_KEYS = ['dc6zaTOxFJmzC', '3o7aCTfyhYawdOXcFW', 'qWUOsgVg5KXBn2lnZWM8sTfbuJjHn6Vk'];

const parseDurationToSeconds = (timeStr) => {
  if (!timeStr || timeStr.toLowerCase().includes('live') || timeStr.toLowerCase().includes('vivo')) return 0;
  const parts = String(timeStr).split(':').map(Number).reverse();
  let secs = 0;
  if (parts[0]) secs += parts[0];
  if (parts[1]) secs += parts[1] * 60;
  if (parts[2]) secs += parts[2] * 3600;
  return secs;
};

const SEARCH_CACHE_TTL = 10 * 60 * 1000;
const SEARCH_CACHE_MAX = 100;
const searchCache = new Map();

export async function ytsearch(query, limit = 10) {
  const texto = String(query || '').trim();
  if (!texto) throw new Error('Debes escribir qué buscar en YouTube.');

  const cacheKey = texto.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached) {
    if (cached.expiresAt > Date.now()) return cached.items.slice(0, limit);
    searchCache.delete(cacheKey);
  }

  const payload = {
    context: {
      client: {
        hl: 'es',
        gl: 'US',
        clientName: 'WEB',
        clientVersion: '2.20240105.01.00'
      }
    },
    query: texto
  };

  const { data } = await axios.post('https://www.youtube.com/youtubei/v1/search', payload, {
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    },
    timeout: 10000
  });

  const results = [];
  const extractVideos = (obj) => {
    if (Array.isArray(obj)) {
      for (const item of obj) extractVideos(item);
    } else if (typeof obj === 'object' && obj !== null) {
      if (obj.videoRenderer) {
        results.push(obj.videoRenderer);
      } else {
        for (const key of Object.keys(obj)) extractVideos(obj[key]);
      }
    }
  };
  extractVideos(data);

  const items = results.map((v) => {
    const thumbnails = v.thumbnail?.thumbnails || [];
    const bestThumb = thumbnails.length ? thumbnails[thumbnails.length - 1].url : '';
    const movingThumb = v.richThumbnail?.movingThumbnailRenderer?.movingThumbnailDetails?.thumbnails?.[0]?.url || '';

    const durationText = v.lengthText?.simpleText || v.lengthText?.runs?.[0]?.text || 'Live';
    const durationSeconds = parseDurationToSeconds(durationText);

    const channelName = v.ownerText?.runs?.[0]?.text || '';
    const channelId = v.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId || '';
    const channelAvatars = v.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail?.thumbnails || [];
    const bestAvatar = channelAvatars.length ? channelAvatars[channelAvatars.length - 1].url : '';

    const description = v.detailedMetadataSnippets?.[0]?.snippetText?.runs?.map((r) => r.text).join('')
      || v.descriptionSnippet?.runs?.map((r) => r.text).join('')
      || '';

    const isLive = v.badges?.some((b) => b.metadataBadgeRenderer?.style === 'BADGE_STYLE_TYPE_LIVE_NOW') || false;
    const is4K = v.badges?.some((b) => b.metadataBadgeRenderer?.label === '4K') || false;

    return {
      title: v.title?.runs?.[0]?.text || '',
      url: `https://www.youtube.com/watch?v=${v.videoId}`,
      id: v.videoId,
      description: description,
      thumb: bestThumb,
      thumbnail: bestThumb,
      preview: movingThumb,
      duration: {
        text: durationText,
        seconds: durationSeconds
      },
      views: v.viewCountText?.simpleText || v.shortViewCountText?.simpleText || '',
      publishDate: v.publishedTimeText?.simpleText || '',
      author: {
        name: channelName,
        id: channelId,
        url: channelId ? `https://www.youtube.com/channel/${channelId}` : '',
        avatar: bestAvatar
      },
      isLive: isLive,
      is4K: is4K
    };
  }).filter((i) => i.id && i.title);

  if (items.length && searchCache.size >= SEARCH_CACHE_MAX) {
    searchCache.delete(searchCache.keys().next().value);
  }
  if (items.length) {
    searchCache.set(cacheKey, { items, expiresAt: Date.now() + SEARCH_CACHE_TTL });
  }

  return items.slice(0, limit);
}

export async function giphy(query, limit = 10) {
  const texto = String(query || '').trim();
  if (!texto) throw new Error('Búsqueda vacía');
  let ultimo = null;

  for (const key of GIPHY_KEYS) {
    try {
      const { data } = await axios.get('https://api.giphy.com/v1/gifs/search', {
        params: { api_key: key, q: texto, limit: Math.min(Math.max(Number(limit) || 10, 1), 25), rating: 'pg-13', lang: 'es' },
        headers: { 'User-Agent': UA },
        timeout: 12000
      });
      const items = (data?.data || []).map((gif) => ({
        title: gif.title || '',
        gif: gif.images?.original?.url || null,
        mp4: gif.images?.original_mp4?.mp4 || gif.images?.original?.mp4 || null,
        preview: gif.images?.fixed_height?.url || null,
        image: gif.images?.original?.url || null
      })).filter((g) => g.gif || g.mp4);
      if (items.length) return items;
    } catch (e) {
      ultimo = e;
    }
  }

  throw new Error(ultimo?.message || 'Giphy no respondió');
}

export async function getLyrics(query) {
  const texto = String(query || '').trim();
  if (!texto) throw new Error('Búsqueda vacía');

  const { data } = await axios.get('https://lrclib.net/api/search', {
    params: { q: texto },
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    timeout: 12000
  });

  const hit = Array.isArray(data) ? data.find((t) => t.plainLyrics || t.syncedLyrics) : null;
  if (!hit) throw new Error('No encontré la letra de esa canción.');
  return {
    title: hit.trackName,
    artist: hit.artistName,
    album: hit.albumName || null,
    lyrics: hit.plainLyrics || String(hit.syncedLyrics || '').replace(/\[[^\]]*\]/g, '').trim(),
    duration: hit.duration || null
  };
}
