import axios from 'axios';

const UA = 'Mozilla/5.0 (Linux; Android 11; Redmi Note 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const ORIGIN = 'https://iframe.y2meta-uk.com';
const KEY_TTL_MS = 5 * 60 * 1000;
const TUNNEL_TTL_MS = 60 * 1000;
const TIMEOUT_CONV_MS = 5000;

const keyCache = new Map();
const tunnelCache = new Map();

function y2mateExtraerVideoId(entrada) {
  const patrones = [
    /(?:youtube\.com\/watch\?(?:[^#]*&)?v=)([A-Za-z0-9_-]{11})/,
    /(?:youtu\.be\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/,
    /(?:music\.youtube\.com\/watch\?(?:[^#]*&)?v=)([A-Za-z0-9_-]{11})/
  ];
  for (const patron of patrones) {
    const m = entrada.match(patron);
    if (m) return m[1];
  }
  if (/^[A-Za-z0-9_-]{11}$/.test(entrada.trim())) return entrada.trim();
  return null;
}

async function y2mateBuscarVideoId(query) {
  const body = {
    context: {
      client: {
        clientName: 'WEB',
        clientVersion: '2.20250701.09.00',
        hl: 'es',
        gl: 'AR'
      }
    },
    query,
    params: ''
  };

  const { data } = await axios.post(
    'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
    body,
    {
      headers: {
        'User-Agent': UA,
        'Content-Type': 'application/json',
        'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
        'X-YouTube-Client-Name': '1',
        'X-YouTube-Client-Version': '2.20250701.09.00'
      },
      timeout: 10000
    }
  );

  const contents =
    data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents?.[0]
      ?.itemSectionRenderer?.contents || [];

  for (const item of contents) {
    if (item?.videoRenderer?.videoId) {
      return item.videoRenderer.videoId;
    }
  }

  throw new Error('No se encontraron resultados en YouTube');
}

async function y2mateMeta(videoId) {
  try {
    const { data } = await axios.get('https://www.youtube.com/oembed', {
      params: { url: `https://www.youtube.com/watch?v=${videoId}`, format: 'json' },
      headers: { 'User-Agent': UA },
      timeout: 5000
    });
    return {
      title: data.title || null,
      thumb: data.thumbnail_url || null,
      author: data.author_name || null
    };
  } catch {
    return { title: null, thumb: null, author: null };
  }
}

async function y2mateKey(videoId) {
  const cacheado = keyCache.get(videoId);
  if (cacheado && cacheado.exp > Date.now()) return cacheado.key;

  let ultimoError = null;
  for (let intento = 0; intento < 2; intento++) {
    try {
      const { data } = await axios.get('https://cnv.cx/v2/sanity/key', {
        params: { id: videoId },
        headers: { 'User-Agent': UA, 'Accept': '*/*', 'Origin': ORIGIN, 'Referer': `${ORIGIN}/` },
        timeout: 8000
      });
      if (data && data.key) {
        keyCache.set(videoId, { key: data.key, exp: Date.now() + KEY_TTL_MS });
        return data.key;
      }
      ultimoError = new Error('Respuesta sin key');
    } catch (e) {
      ultimoError = e;
      if (intento === 0) await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw new Error(`No se pudo obtener la clave del convertidor: ${ultimoError?.message || 'error desconocido'}`);
}

async function y2mateConvertir(key, videoId, params) {
  const form = new URLSearchParams({
    link: `https://www.youtube.com/watch?v=${videoId}`,
    videoId,
    filenameStyle: 'pretty',
    ...params
  });
  try {
    const { data } = await axios.post('https://cnv.cx/v2/converter', form.toString(), {
      headers: {
        'User-Agent': UA,
        'Accept': '*/*',
        'Content-Type': 'application/x-www-form-urlencoded',
        'Origin': ORIGIN,
        'Referer': `${ORIGIN}/`,
        'key': key
      },
      timeout: TIMEOUT_CONV_MS
    });
    return data && data.url ? data.url : null;
  } catch {
    return null;
  }
}

function y2mateTunnelCacheGet(videoId) {
  const c = tunnelCache.get(videoId);
  if (!c || c.exp <= Date.now()) return null;
  return c.data;
}

function y2mateTunnelCacheSet(videoId, data) {
  tunnelCache.set(videoId, { data, exp: Date.now() + TUNNEL_TTL_MS });
  if (tunnelCache.size > 100) {
    const ahora = Date.now();
    for (const [k, v] of tunnelCache) {
      if (v.exp <= ahora) tunnelCache.delete(k);
    }
  }
}

async function y2mateTanda(key, videoId) {
  const trabajos = [
    { tipo: 'audio', etiqueta: '320kbps', params: { format: 'mp3', audioBitrate: '320' } },
    { tipo: 'video', etiqueta: '720p', params: { format: 'mp4', videoQuality: '720', vCodec: 'h264' } },
    { tipo: 'video', etiqueta: '360p', params: { format: 'mp4', videoQuality: '360', vCodec: 'h264' } }
  ];

  const audio = {};
  const video = {};

  const resultados = await Promise.all(
    trabajos.map((t) => y2mateConvertir(key, videoId, t.params).then((u) => ({ t, u })))
  );

  for (const { t, u } of resultados) {
    if (!u) continue;
    if (t.tipo === 'audio') audio[t.etiqueta] = u;
    else video[t.etiqueta] = u;
  }

  return { audio, video };
}

export async function y2mateDownload(entrada) {
  if (!entrada || typeof entrada !== 'string') throw new Error('Parámetro inválido');
  const limpio = entrada.trim();
  if (!limpio) throw new Error('URL o texto vacío');

  let videoId = y2mateExtraerVideoId(limpio);
  if (!videoId) {
    if (limpio.length < 2) throw new Error('Texto de búsqueda demasiado corto');
    videoId = await y2mateBuscarVideoId(limpio);
  }

  const cacheado = y2mateTunnelCacheGet(videoId);
  if (cacheado) return cacheado;

  const [meta, key] = await Promise.all([y2mateMeta(videoId), y2mateKey(videoId)]);

  let { audio, video } = await y2mateTanda(key, videoId);

  if (!Object.keys(audio).length && !Object.keys(video).length) {
    await new Promise((r) => setTimeout(r, 2000));
    const reintento = await y2mateTanda(key, videoId);
    audio = reintento.audio;
    video = reintento.video;
  }

  if (!Object.keys(audio).length && !Object.keys(video).length) {
    throw new Error('No se pudieron obtener enlaces de descarga');
  }

  const low = video['360p'] || video['720p'] || audio['320kbps'] || null;
  const high = video['720p'] || video['360p'] || audio['320kbps'] || null;

  const resultado = {
    videoId,
    title: meta.title,
    thumb: meta.thumb,
    author: meta.author,
    download: { low, high, audio, video }
  };

  y2mateTunnelCacheSet(videoId, resultado);
  return resultado;
}
