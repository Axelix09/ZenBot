import ytSearch from 'yt-search';
import { ssyoutubeMedia } from './ssyoutube.js';

const UA = 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip';
const CLIENT = {
  clientName: 'ANDROID',
  clientVersion: '20.10.38',
  androidSdkVersion: 34,
  osName: 'Android',
  osVersion: '14',
  hl: 'es',
  gl: 'US'
};

export const extractVideoId = (input) => {
  const texto = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(texto)) return texto;
  const match = texto.match(/(?:v=|youtu\.be\/|shorts\/|live\/|embed\/)([A-Za-z0-9_-]{11})/);
  return match ? match[1] : null;
};

const segundos = (valor) => {
  if (typeof valor === 'number') return valor;
  if (valor && typeof valor === 'object' && Number.isFinite(valor.seconds)) return valor.seconds;
  return 0;
};

const duracionTexto = (total) => {
  const n = Math.max(0, Math.round(Number(total) || 0));
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = n % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

const resolver = async (input) => {
  const id = extractVideoId(input);
  if (id) return { id, meta: null };
  const res = await ytSearch(String(input || '').trim());
  const primero = res?.videos?.[0];
  if (!primero) throw new Error('No se encontraron resultados en YouTube.');
  return {
    id: extractVideoId(primero.id || primero.url),
    meta: {
      title: primero.title,
      author: primero.author?.name || 'YouTube',
      duration: primero.timestamp || '-',
      thumbnail: primero.thumbnail || ''
    }
  };
};

const player = async (id) => {
  const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': UA,
      'X-Youtube-Client-Name': '3',
      'X-Youtube-Client-Version': '20.10.38'
    },
    body: JSON.stringify({ context: { client: CLIENT }, videoId: id, contentCheckOk: true, racyCheckOk: true }),
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error(`YouTube respondió ${res.status}`);
  const data = await res.json().catch(() => null);
  const estado = data?.playabilityStatus?.status;
  if (estado && estado !== 'OK') throw new Error(data?.playabilityStatus?.reason || `estado ${estado}`);
  if (!data) throw new Error('YouTube no devolvió el video.');
  return data;
};

const elegirFormato = (data, esAudio) => {
  const adaptive = data?.streamingData?.adaptiveFormats || [];
  const progressive = data?.streamingData?.formats || [];

  if (esAudio) {
    const pool = adaptive.filter((f) => f.url && String(f.mimeType || '').startsWith('audio/'));
    const m4a = pool.filter((f) => String(f.mimeType).includes('mp4'));
    const elegido = (m4a.length ? m4a : pool).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
    if (!elegido) throw new Error('El video no tiene pista de audio disponible.');
    return elegido;
  }

  const pool = progressive.filter((f) => f.url && String(f.mimeType || '').includes('video/mp4'));
  const elegido = pool.sort((a, b) => (b.height || 0) - (a.height || 0))[0];
  if (!elegido) throw new Error('YouTube no ofreció un video con audio.');
  return elegido;
};

const armar = (data, esAudio, meta, formato) => {
  const detalles = data?.videoDetails || {};
  const ext = esAudio ? (String(formato.mimeType).includes('mp4') ? 'm4a' : 'webm') : 'mp4';
  const calidad = esAudio
    ? `${Math.round((formato.bitrate || 0) / 1000) || 128}kbps`
    : (formato.qualityLabel || (formato.height ? `${formato.height}p` : '360p'));

  return {
    url: formato.url,
    download: formato.url,
    title: detalles.title || meta?.title || 'Video de YouTube',
    author: detalles.author || meta?.author || 'YouTube',
    duration: duracionTexto(Number(detalles.lengthSeconds) || segundos(meta?.duration)),
    thumb: detalles?.thumbnail?.thumbnails?.slice(-1)[0]?.url || meta?.thumbnail || null,
    quality: calidad,
    ext,
    mime: esAudio ? (ext === 'm4a' ? 'audio/mp4' : 'audio/webm') : 'video/mp4'
  };
};

export async function youtubeDownload(query, type = 'video', quality) {
  const esAudio = type === 'audio';
  const { id, meta } = await resolver(query);
  if (!id) throw new Error('No se pudo resolver el video de YouTube.');

  try {
    const alterno = await ssyoutubeMedia(`https://www.youtube.com/watch?v=${id}`, esAudio ? 'audio' : 'video');
    return {
      url: alterno.url,
      download: alterno.url,
      title: alterno.title || meta?.title || 'Video de YouTube',
      author: meta?.author || 'YouTube',
      duration: duracionTexto(alterno.duration),
      thumb: alterno.thumbnail || meta?.thumbnail || null,
      quality: alterno.quality,
      ext: alterno.ext,
      mime: alterno.mime
    };
  } catch {
    // SSYouTube no respondió: seguimos con la extracción directa.
  }

  const data = await player(id);
  return armar(data, esAudio, meta, elegirFormato(data, esAudio));
}

export async function ytdlpInfoUrl(query) {
  const info = await youtubeDownload(query, 'video');
  return { ...info, title: info.title, thumbnail: info.thumb };
}
