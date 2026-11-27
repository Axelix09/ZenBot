import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const CANDIDATES = ['sharp', '@img/sharp-wasm32'];

let loader = null;
let lastError = null;

const resolve = () => {
  if (loader) return loader;
  for (const id of CANDIDATES) {
    try {
      const mod = require(id);
      const candidate = typeof mod === 'function' ? mod : mod?.default;
      if (typeof candidate === 'function') {
        loader = candidate;
        return loader;
      }
    } catch (error) {
      lastError = error;
    }
  }
  const detail = lastError?.message?.split('\n')[0];
  throw new Error(`No se pudo cargar sharp${detail ? `: ${detail}` : ''}. Instalá sharp o @img/sharp-wasm32.`);
};

export const sharp = (...args) => resolve()(...args);

export const hasSharp = () => {
  try {
    resolve();
    return true;
  } catch {
    return false;
  }
};
