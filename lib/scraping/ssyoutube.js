// Proveedor SSYouTube: usa la API de ssyoutube-downloader.com

const API = 'https://apipy.ssyoutube-downloader.com';
const SITE = 'https://www.ssyoutube-downloader.com/es';
const UA = 'Mozilla/5.0 (Linux; Android 11; Redmi Note 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const TIMEOUT = 20000;

const limpiar = (url) => {
  const valor = String(url || '').trim();
  let parsed;
  try {
    parsed = new URL(valor.includes('://') ? valor : `https://${valor}`);
  } catch {
    throw new Error('Enlace de YouTube inválido.');
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (!['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'].includes(host)) {
    throw new Error('El enlace debe ser de YouTube.');
  }
  return parsed.href;
};

const pedirInfo = async (videoUrl) => {
  const respuesta = await fetch(`${API}/youtube/info?url=${encodeURIComponent(videoUrl)}`, {
    headers: { Accept: 'application/json, */*', 'User-Agent': UA, Referer: SITE },
    signal: AbortSignal.timeout(TIMEOUT)
  });
  const texto = await respuesta.text();
  let datos = null;
  try {
    datos = JSON.parse(texto);
  } catch {}
  if (!respuesta.ok || !datos || datos.error) {
    throw new Error(datos?.error || datos?.message || `SSYouTube respondió ${respuesta.status}`);
  }
  return datos;
};

const enlace = (videoUrl, tipo, altura) => {
  const parametros = new URLSearchParams({ url: videoUrl, type: tipo });
  if (tipo === 'video' && altura) parametros.set('height', String(altura));
  return `${API}/youtube/download?${parametros}`;
};

export async function ssyoutubeMedia(input, type = 'video') {
  const esAudio = type === 'audio';
  const videoUrl = limpiar(input);
  const datos = await pedirInfo(videoUrl);

  let url;
  let ext;
  let mime;
  let quality;

  if (esAudio) {
    url = enlace(videoUrl, 'audio');
    ext = 'mp3';
    mime = 'audio/mpeg';
    quality = datos.audio_formats?.[0]?.quality || 'MP3';
  } else {
    const videos = (Array.isArray(datos.video_formats) ? datos.video_formats : [])
      .filter((formato) => Number.isFinite(Number(formato.height)))
      .sort((a, b) => Number(b.height) - Number(a.height));
    if (!videos.length) throw new Error('SSYouTube no ofreció video para ese enlace.');
    const elegido = videos[0];
    const altura = Number(elegido.height);
    url = enlace(videoUrl, 'video', altura);
    ext = 'mp4';
    mime = 'video/mp4';
    quality = elegido.quality || `${altura}p`;
  }

  return {
    url,
    download: url,
    ext,
    mime,
    quality,
    title: datos.title || 'Video de YouTube',
    duration: Number(datos.duration) || 0,
    thumbnail: datos.thumbnail || '',
    source: videoUrl,
    provider: 'SSYouTube'
  };
}
