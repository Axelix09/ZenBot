import axios from 'axios';
import fs from 'node:fs';

const MAX_REMOTE_MEDIA_BYTES = 100 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 25_000;
const MEDIA_USER_AGENT = 'Mozilla/5.0 (compatible; ZenBot/1.0; +https://github.com/Axelix09/ZenBot)';

function decodeDataUrl(value) {
  const comma = value.indexOf(',');
  if (comma < 0) throw new Error('Data URL inválida');
  const metadata = value.slice(5, comma);
  const data = value.slice(comma + 1);
  return /;base64/i.test(metadata)
    ? Buffer.from(data, 'base64')
    : Buffer.from(decodeURIComponent(data));
}

/**
 * Prepara contenido de medios para Baileys sin pasar nunca URLs en el payload:
 * URLs HTTP(S) se descargan como Buffer y rutas locales se abren como Readable.
 */
export async function prepareOutboundMedia(source, { timeout = DEFAULT_TIMEOUT_MS, maxBytes = MAX_REMOTE_MEDIA_BYTES } = {}) {
  if (Buffer.isBuffer(source)) return source;
  if (source instanceof Uint8Array) return Buffer.from(source);
  if (source && typeof source.pipe === 'function' && typeof source.on === 'function') return { stream: source };
  if (typeof source !== 'string' || !source.trim()) throw new TypeError('El origen del medio debe ser una URL, ruta local, Buffer o stream');

  const sourceValue = source.trim();
  const value = sourceValue.startsWith('//') ? `https:${sourceValue}` : sourceValue;
  if (/^data:/i.test(value)) {
    const buffer = decodeDataUrl(value);
    if (!buffer.length || buffer.length > maxBytes) throw new Error('El medio en memoria está vacío o supera el límite permitido');
    return buffer;
  }

  let remoteUrl;
  try {
    remoteUrl = new URL(value);
  } catch {
    if (/^[a-z][a-z\d+.-]*:/i.test(value)) throw new Error('URL de medio mal formada');
    // Una cadena que no sea una URL HTTP(S) se trata como ruta local.
    return { stream: fs.createReadStream(value) };
  }

  if (!['http:', 'https:'].includes(remoteUrl.protocol)) {
    if (remoteUrl.protocol === 'file:') return { stream: fs.createReadStream(remoteUrl)};
    throw new Error(`Protocolo de medio no permitido: ${remoteUrl.protocol}`);
  }

  const { data, headers } = await axios.get(remoteUrl.href, {
    responseType: 'arraybuffer',
    timeout,
    maxContentLength: maxBytes,
    maxBodyLength: maxBytes,
    maxRedirects: 5,
    headers: { 'User-Agent': MEDIA_USER_AGENT }
  });
  const contentType = String(headers?.['content-type'] || '').toLowerCase();
  if (contentType.includes('text/html') || contentType.includes('application/json')) {
    throw new Error(`El origen remoto devolvió ${contentType}, no un archivo multimedia`);
  }
  const buffer = Buffer.from(data);
  if (!buffer.length || buffer.length > maxBytes) throw new Error('El medio remoto está vacío o supera el límite permitido');
  return buffer;
}
