// ZenBot © Axelix09
// Carga la fuente Arimo Bold. Si falta el archivo local, la descarga una vez y la guarda.
import { GlobalFonts } from '@napi-rs/canvas';
import { existsSync, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

export const FONT_NAME = 'BratSans';

// Fuente libre Arimo (licencia OFL). Se usa la variable: el peso 700 se pide al dibujar.
const FONT_URL = 'https://raw.githubusercontent.com/google/fonts/main/ofl/arimo/Arimo%5Bwght%5D.ttf';

const cache = new Map();

async function descargar(destino) {
  const res = await fetch(FONT_URL, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`la descarga falló (HTTP ${res.status})`);
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length < 10000) throw new Error('la fuente llegó incompleta');
  try {
    await mkdir(dirname(destino), { recursive: true });
    await writeFile(destino, buffer);
    return destino;
  } catch {
    const alterno = join(tmpdir(), 'Arimo-Bold.ttf');
    await writeFile(alterno, buffer);
    return alterno;
  }
}

export function ensureBratFont(fontPath) {
  if (cache.has(fontPath)) return cache.get(fontPath);

  const tarea = (async () => {
    try {
      let existe = false;
      try { existe = existsSync(fontPath) && statSync(fontPath).size > 10000; } catch {}
      const ruta = existe ? fontPath : await descargar(fontPath);
      GlobalFonts.registerFromPath(ruta, FONT_NAME);
      return true;
    } catch (err) {
      console.error('[fonts] no pude cargar Arimo:', err?.message || err);
      return false;
    }
  })();

  cache.set(fontPath, tarea);
  return tarea;
}
