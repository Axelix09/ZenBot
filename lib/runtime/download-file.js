import fs from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { runtimePath } from './utils.js';

function tamanoExcedido(bytes, maxBytes) {
  const error = new Error(`El archivo supera el límite permitido (${Math.round(bytes / (1024 * 1024))} MB, máximo ${Math.round(maxBytes / (1024 * 1024))} MB)`);
  error.code = 'TOO_LARGE';
  error.bytes = bytes;
  return error;
}

export const MEDIA_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const ESTADOS_REINTENTABLES = new Set([429, 500, 502, 503, 504]);
const ESPERA_MAXIMA_REINTENTO_MS = 5_000;

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function pausaReintento(response, intento) {
  const retryAfter = Number(response.headers.get('retry-after') || 0);
  if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.min(retryAfter * 1000, ESPERA_MAXIMA_REINTENTO_MS);
  return Math.min(800 * (intento + 1), ESPERA_MAXIMA_REINTENTO_MS);
}

export async function downloadToFile(url, filePath, { headers = {}, timeoutMs = 120_000, userAgent = MEDIA_USER_AGENT, maxBytes, retries = 2 } = {}) {
  try {
    let response;
    for (let intento = 0; ; intento += 1) {
      response = await fetch(url, {
        headers: { 'User-Agent': userAgent, 'Accept-Encoding': 'identity', ...headers },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow'
      });
      if (response.ok) break;
      const status = response.status;
      const pausa = ESTADOS_REINTENTABLES.has(status) && intento < retries ? pausaReintento(response, intento) : 0;
      await response.body?.cancel().catch(() => {});
      if (pausa) {
        await esperar(pausa);
        continue;
      }
      const error = new Error(`El servidor respondió HTTP ${status}`);
      error.status = status;
      throw error;
    }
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
