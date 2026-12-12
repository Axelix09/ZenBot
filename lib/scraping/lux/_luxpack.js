// Carga el paquete cifrado de scrapers locales.
// La clave se lee de process.env.LUX_PACK_KEY (nunca está en el repo).
import { createDecipheriv, scryptSync } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const META_FILE = path.join(HERE, 'luxpack.json');

let cached = null;

export function loadPack() {
  if (!cached) {
    cached = (async () => {
      const clave = process.env.LUX_PACK_KEY;
      if (!clave) throw new Error('Falta LUX_PACK_KEY: no se pueden descifrar los scrapers locales');

      const pack = JSON.parse(readFileSync(META_FILE, 'utf8'));
      const partes = readdirSync(HERE)
        .filter((n) => /^luxpack\.part\d+$/.test(n))
        .sort();
      if (partes.length !== pack.parts) throw new Error('Faltan partes del paquete de scrapers');

      const cifrado = Buffer.from(
        partes.map((n) => readFileSync(path.join(HERE, n), 'utf8').replace(/\s+/g, '')).join(''),
        'base64'
      );
      const llave = scryptSync(clave, Buffer.from(pack.salt, 'base64'), 32);
      const decipher = createDecipheriv('aes-256-gcm', llave, Buffer.from(pack.iv, 'base64'));
      decipher.setAuthTag(Buffer.from(pack.tag, 'base64'));
      const zip = Buffer.concat([decipher.update(cifrado), decipher.final()]);
      const contenido = JSON.parse(brotliDecompressSync(zip).toString('utf8'));

      // Va dentro de node_modules para que los imports de axios/cheerio resuelvan.
      const dir = path.join(HERE, '..', '..', 'node_modules', `.luxpack-${process.pid}`);
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dir, { recursive: true });

      for (const [nombre, texto] of Object.entries(contenido.files)) {
        writeFileSync(path.join(dir, nombre), texto);
      }

      const ruta = pathToFileURL(path.join(dir, contenido.entry)).href;
      try {
        return await import(ruta);
      } finally {
        setTimeout(() => rmSync(dir, { recursive: true, force: true }), 10000).unref();
      }
    })();
  }
  return cached;
}
