import axios from 'axios';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

let _clientId = null;
let _clientTime = 0;

const segundos = (ms) => {
  const total = Math.round((Number(ms) || 0) / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

async function obtenerClientId() {
  if (_clientId && Date.now() - _clientTime < 60 * 60 * 1000) return _clientId;

  const { data: html } = await axios.get('https://soundcloud.com/', {
    headers: { 'User-Agent': UA, Accept: 'text/html' },
    timeout: 15000
  });

  const scripts = [...String(html).matchAll(/src="(https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
  for (const script of scripts.slice(-8)) {
    try {
      const { data: js } = await axios.get(script, { headers: { 'User-Agent': UA }, timeout: 15000 });
      const id = String(js).match(/client_id\s*[:=]\s*["']([a-zA-Z0-9]{32})["']/)?.[1];
      if (id) {
        _clientId = id;
        _clientTime = Date.now();
        return id;
      }
    } catch {}
  }

  throw new Error('SoundCloud no devolvió su clave pública.');
}

export async function soundcloudDownload(consulta) {
  const url = String(consulta || '').trim();
  if (!url) throw new Error('Se requiere un enlace de SoundCloud.');

  const client_id = await obtenerClientId();
  const { data: track, status } = await axios.get('https://api-v2.soundcloud.com/resolve', {
    params: { url, client_id },
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    timeout: 15000,
    validateStatus: () => true
  });

  if (status !== 200 || !track) throw new Error(track?.message || 'No se pudo leer la canción de SoundCloud.');

  const progresivo = (track.media?.transcodings || []).find((t) => t.format?.protocol === 'progressive' && t.url)
    || (track.media?.transcodings || []).find((t) => t.url);
  if (!progresivo) throw new Error('SoundCloud no ofreció una pista descargable.');

  const { data: media, status: estado } = await axios.get(progresivo.url, {
    params: { client_id },
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    timeout: 20000,
    validateStatus: () => true
  });

  if (estado !== 200 || !media?.url) throw new Error('SoundCloud no devolvió el audio.');

  return {
    url: media.url,
    download: media.url,
    title: track.title || 'SoundCloud',
    author: track.user?.username || 'Desconocido',
    duration: segundos(track.full_duration || track.duration),
    thumb: track.artwork_url || track.user?.avatar_url || null,
    quality: progresivo.preset || '',
    ext: /mpeg|mp3/i.test(String(progresivo.format?.mime_type || '')) ? 'mp3' : 'm4a'
  };
}
