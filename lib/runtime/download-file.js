import fs from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { runtimePath } from './tmpdir.js';

function tamanoExcedido(bytes, maxBytes) {
  const error = new Error(`El archivo supera el límite permitido (${Math.round(bytes / (1024 * 1024))} MB, máximo ${Math.round(maxBytes / (1024 * 1024))} MB)`);
  error.code = 'TOO_LARGE';
  error.bytes = bytes;
  return error;
}

export const MEDIA_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Baja una URL a un archivo con `fetch` nativo.
 *
 * No usa el streaming de axios: con el endpoint de streaming de LuxInfinity
 * (`/api/yt/stream`) axios se queda colgado a los ~96 KB y la descarga nunca
 * termina, así que play/ytmp3/ytmp4 no llegaban a mandar el archivo.
 */
export async function downloadToFile(url, filePath, { headers = {}, timeoutMs = 120_000, userAgent = MEDIA_USER_AGENT, maxBytes } = {}) {
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': userAgent, 'Accept-Encoding': 'identity', ...headers },
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'follow'
    });
    if (!response.ok) throw new Error(`El servidor respondió HTTP ${response.status}`);
    if (!response.body) throw new Error('La respuesta no trajo datos');

    const declarado = Number(response.headers.get('content-length') || 0);
    if (maxBytes && declarado > maxBytes) throw tamanoExcedido(declarado, maxBytes);

    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(filePath));
    const { size } = await fs.promises.stat(filePath);
    if (maxBytes && size > maxBytes) throw tamanoExcedido(size, maxBytes);
    return { size, contentType };
  } catch (error) {
    await fs.promises.rm(filePath, { force: true }).catch(() => {});
    throw error;
  }
}

export async function downloadToRuntimeFile(url, { prefix = 'download', extension = '', headers = {}, timeout = 60_000, minBytes = 1 } = {}) {
  const filePath = runtimePath(prefix, extension);
  try {
    const { size } = await downloadToFile(url, filePath, { headers, timeoutMs: timeout });
    if (size < minBytes) throw new Error(`archivo temporal inválido (${size} bytes)`);
    return filePath;
  } catch (error) {
    await fs.promises.rm(filePath, { force: true }).catch(() => {});
    throw error;
  }
}

export const createRuntimeFiles = () => {
  const paths = [];
  return {
    async download(url, options) {
      const filePath = await downloadToRuntimeFile(url, options);
      paths.push(filePath);
      return filePath;
    },
    cleanup: () => Promise.all(paths.splice(0).map((filePath) => removeRuntimeFile(filePath)))
  };
};

export const removeRuntimeFile = (filePath) => fs.promises.rm(filePath, { force: true }).catch(() => {});
