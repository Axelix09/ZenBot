import axios from 'axios';
import ytSearch from 'yt-search';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const GIPHY_KEYS = ['dc6zaTOxFJmzC', '3o7aCTfyhYawdOXcFW', 'qWUOsgVg5KXBn2lnZWM8sTfbuJjHn6Vk'];

export async function ytsearch(query, limit = 1) {
  const texto = String(query || '').trim();
  if (!texto) throw new Error('Debes escribir qué buscar en YouTube.');
  const res = await ytSearch(texto);
  const videos = (res?.videos || []).slice(0, Math.max(1, Number(limit) || 1));
  if (!videos.length) throw new Error('sin_resultados');
  return videos.map((v) => ({
    id: v.videoId || v.id,
    url: v.url || (v.videoId ? `https://www.youtube.com/watch?v=${v.videoId}` : ''),
    title: v.title,
    thumb: v.thumbnail,
    duration: v.duration?.text || v.timestamp || '0:00',
    author: v.author?.name || 'YouTube'
  }));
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
