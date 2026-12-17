import axios from 'axios';
import https from 'node:https';
import { ytsearch as luxYtsearch } from './extras.js';
import YT from './dk/ytdl.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export const extractVideoId = (input) => {
  const texto = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(texto)) return texto;
  const match = texto.match(/(?:v=|youtu\.be\/|shorts\/|live\/|embed\/)([A-Za-z0-9_-]{11})/);
  return match ? match[1] : null;
};

const parseDurationToSeconds = (timeStr) => {
  if (!timeStr || /live|vivo/i.test(timeStr)) return 0;
  const parts = String(timeStr).split(':').map(Number).reverse();
  let secs = 0;
  if (parts[0]) secs += parts[0];
  if (parts[1]) secs += parts[1] * 60;
  if (parts[2]) secs += parts[2] * 3600;
  return secs;
};

const duracionTexto = (total) => {
  const n = Math.max(0, Math.round(Number(total) || 0));
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = n % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

const isYoutubeUrl = (value) => {
  try {
    const u = new URL(String(value).includes('://') ? value : `https://${value}`);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    return ['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'].includes(host);
  } catch {
    return false;
  }
};

const buscar = async (consulta) => {
  const items = await luxYtsearch(consulta, 1);
  if (!items || !items.length) throw new Error('No se encontraron resultados en YouTube.');
  const first = items[0];
  const id = first.id || extractVideoId(first.url);
  return {
    id,
    title: first.title || 'Video de YouTube',
    author: (typeof first.author === 'string' ? first.author : (first.author?.name || 'YouTube')),
    duration: (typeof first.duration === 'string' ? first.duration : (first.duration?.text || '-')),
    thumbnail: first.thumb || first.thumbnail || (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '')
  };
};

const API_BASE = 'https://apipy.ssyoutube-downloader.com';
const SITE_URL = 'https://www.ssyoutube-downloader.com/es';

const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 8, maxFreeSockets: 2, timeout: 30000 });

const client = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
  maxRedirects: 5,
  decompress: true,
  httpAgent: httpsAgent,
  headers: { Accept: 'application/json, */*', 'User-Agent': 'Mozilla/5.0 (Linux; Android 11; Redmi Note 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36', Referer: SITE_URL },
  validateStatus: (s) => s >= 200 && s < 400
});

function cleanUrl(url) {
  const value = String(url || '').trim();
  let parsed;
  try { parsed = new URL(value.includes('://') ? value : `https://${value}`); } catch { throw new TypeError('URL de YouTube inválida'); }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (!['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'].includes(host)) throw new TypeError('La URL debe pertenecer a YouTube');
  return parsed.href;
}

function normalizeFormats(data, videoUrl) {
  const videoFormats = Array.isArray(data.video_formats) ? data.video_formats : [];
  const audioFormats = Array.isArray(data.audio_formats) ? data.audio_formats : [];
  const videos = videoFormats
    .filter((item) => Number.isFinite(Number(item.height)))
    .map((item) => ({ format: 'mp4', quality: item.quality || `${item.height}p`, height: Number(item.height), size: item.size_mb ?? null, url: `${API_BASE}/youtube/download?url=${encodeURIComponent(videoUrl)}&type=video&height=${item.height}` }))
    .sort((a, b) => b.height - a.height);
  const audios = audioFormats.map((item) => ({ format: item.format || 'mp3', quality: item.quality || 'MP3', url: `${API_BASE}/youtube/download?url=${encodeURIComponent(videoUrl)}&type=audio` }));
  return { videos, audios };
}

function fmtDuration(seconds) {
  if (!seconds || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

async function ssyoutubeInfo(videoUrl) {
  const url = cleanUrl(videoUrl);
  const response = await client.get('/youtube/info', { params: { url } });
  if (!response.data || response.data.error) throw new Error(response.data?.error || response.data?.message || 'Error desconocido');
  const formats = normalizeFormats(response.data, url);
  return {
    sourceUrl: url,
    title: response.data.title || '',
    thumb: response.data.thumbnail || '',
    duration: Number(response.data.duration) || 0,
    audio: formats.audios[0]?.url || null,
    formats: [...formats.videos, ...formats.audios],
    videos: formats.videos
  };
}

export async function youtubeDownload(query, type = 'video', quality) {
  const esAudio = type === 'audio';
  let videoUrl = String(query || '').trim();
  let meta = null;
  if (!isYoutubeUrl(videoUrl)) {
    meta = await buscar(videoUrl);
    videoUrl = `https://www.youtube.com/watch?v=${meta.id}`;
  } else {
    const id = extractVideoId(videoUrl);
    if (id) {
      try { meta = await buscar(id); } catch {}
    }
  }

  // 1) Scraper principal: SSYouTube.
  let ssError = null;
  try {
    const info = await ssyoutubeInfo(videoUrl);

    let url;
    let ext;
    let mime;
    let label;

    if (esAudio) {
      url = info.audio;
      ext = 'mp3';
      mime = 'audio/mpeg';
      label = (info.formats || []).find((f) => f.format !== 'mp4')?.quality || 'MP3';
    } else {
      const videos = info.videos && info.videos.length ? info.videos : (info.formats || []).filter((f) => f.height);
      if (!videos.length) throw new Error('No hay formatos de video disponibles');
      let chosen = videos[0];
      const wanted = Number(String(quality || '').replace(/[^0-9]/g, '')) || 0;
      if (wanted > 0) {
        const exact = videos.find((v) => v.height === wanted);
        if (exact) chosen = exact;
        else {
          const lower = videos.filter((v) => v.height <= wanted);
          chosen = lower.length ? lower[0] : videos[videos.length - 1];
        }
      }
      url = chosen.url;
      ext = chosen.format || 'mp4';
      mime = 'video/mp4';
      label = chosen.quality || (chosen.height ? `${chosen.height}p` : 'video');
    }

    if (!url) throw new Error('No se pudo obtener el enlace de descarga');

    const title = info.title || meta?.title || 'Video de YouTube';
    const author = meta?.author || 'Desconocido';
    const duration = duracionTexto(info.duration) || meta?.duration || '0:00';
    const thumb = info.thumb || meta?.thumbnail || null;

    return {
      url,
      download: url,
      direct: url,
      title,
      author,
      duration,
      thumb,
      quality: label,
      ext,
      mime,
      source: 'ssyoutube'
    };
  } catch (error) {
    ssError = error;
    console.warn(`[youtube] SSYouTube falló; uso DK ytdl como respaldo: ${error?.message || error}`);
  }

  // 2) Respaldo: DK ytdl (@distube/ytdl-core).
  try {
    if (esAudio) {
      const dk = await YT.mp3(videoUrl);
      const title = dk.meta?.title || meta?.title || 'Video de YouTube';
      const author = dk.meta?.channel || meta?.author || 'Desconocido';
      const duration = duracionTexto(dk.meta?.seconds) || meta?.duration || '0:00';
      const thumb = dk.meta?.image || meta?.thumbnail || null;
      return {
        url: null,
        download: null,
        direct: null,
        filePath: dk.path,
        tempDir: null,
        title,
        author,
        duration,
        thumb,
        quality: 'MP3',
        ext: 'mp3',
        mime: 'audio/mpeg',
        source: 'dk-ytdl'
      };
    }

    const dk = await YT.mp4(videoUrl, quality || 'best');
    const title = dk.title || meta?.title || 'Video de YouTube';
    const author = dk.channel || meta?.author || 'Desconocido';
    const duration = duracionTexto(dk.duration) || meta?.duration || '0:00';
    const thumb = dk.thumb?.url || meta?.thumbnail || null;
    return {
      url: dk.videoUrl || null,
      download: dk.videoUrl || null,
      direct: dk.videoUrl || null,
      filePath: dk.path || null,
      tempDir: dk.tempDir || null,
      title,
      author,
      duration,
      thumb,
      quality: dk.quality || 'video',
      ext: 'mp4',
      mime: 'video/mp4',
      source: 'dk-ytdl'
    };
  } catch (dkError) {
    throw new Error(`No se pudo descargar de YouTube. SSYouTube: ${ssError?.message || ssError} | DK ytdl: ${dkError?.message || dkError}`);
  }
}

export async function ytdlpInfoUrl(query) {
  const info = await youtubeDownload(query, 'video');
  return { ...info, title: info.title, thumbnail: info.thumb };
}
