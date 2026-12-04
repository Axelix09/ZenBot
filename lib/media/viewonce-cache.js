import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ARCHIVO = path.join(__dirname, '..', '..', 'tmp', 'viewonce-cache.json');

const CAPAS_EFIMERAS = ['viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension'];
const ENVOLTORIOS = [
  'ephemeralMessage',
  'futureProofMessage',
  'deviceSentMessage',
  'documentWithCaptionMessage',
  'editedMessage',
  'groupStatusMessage',
  'groupStatusMessageV2',
  'associatedChildMessage'
];
const CLAVES = [
  'conversation',
  'extendedTextMessage',
  'imageMessage',
  'videoMessage',
  'ptvMessage',
  'audioMessage',
  'documentMessage',
  'stickerMessage',
  'lottieStickerMessage'
];
const MEDIOS = new Set([
  'imageMessage',
  'videoMessage',
  'ptvMessage',
  'audioMessage',
  'documentMessage',
  'stickerMessage'
]);
const MAX_ENTRADAS = 500;
const TTL_MS = 24 * 60 * 60 * 1000;

const caché = new Map();
let cargada = false;

const cargar = () => {
  if (cargada) return;
  cargada = true;
  try {
    const data = JSON.parse(fs.readFileSync(ARCHIVO, 'utf8'));
    for (const [id, entrada] of Object.entries(data || {})) {
      if (Date.now() - entrada.time <= TTL_MS) caché.set(id, entrada);
    }
  } catch {
    caché.clear();
  }
};

const guardarEnDisco = () => {
  try {
    fs.mkdirSync(path.dirname(ARCHIVO), { recursive: true });
    const plano = {};
    for (const [id, entrada] of caché) plano[id] = entrada;
    const temporal = `${ARCHIVO}.${process.pid}.tmp`;
    fs.writeFileSync(temporal, JSON.stringify(plano));
    fs.renameSync(temporal, ARCHIVO);
  } catch {}
};

const contenidoDirecto = (message) => {
  if (!message || typeof message !== 'object') return null;
  const clave = CLAVES.find((k) => message[k] != null);
  if (!clave) return null;
  return { type: clave, payload: message[clave] };
};

const contenidoInterior = (message, profundidad = 0) => {
  if (!message || typeof message !== 'object' || profundidad > 8) return null;

  const directo = contenidoDirecto(message);
  if (directo) return directo;

  for (const capa of ENVOLTORIOS) {
    const interno = message[capa]?.message;
    if (!interno) continue;
    const encontrado = contenidoInterior(interno, profundidad + 1);
    if (encontrado) return encontrado;
  }

  return null;
};

export const buscarEfimero = (message, profundidad = 0) => {
  if (!message || typeof message !== 'object' || profundidad > 8) return null;

  for (const capa of CAPAS_EFIMERAS) {
    if (!message[capa]?.message) continue;
    const contenido = contenidoInterior(message[capa].message);
    if (contenido) return contenido;
  }

  const directo = contenidoDirecto(message);
  if (directo && (directo.payload?.viewOnce || directo.payload?.viewOnceV2)) return directo;

  for (const capa of ENVOLTORIOS) {
    const interno = message[capa]?.message;
    if (!interno) continue;
    const encontrado = buscarEfimero(interno, profundidad + 1);
    if (encontrado) return encontrado;
  }

  return null;
};

export const guardarViewOnce = (msg) => {
  const id = msg?.key?.id;
  const efimero = buscarEfimero(msg?.message);
  const tieneCapa = Boolean(msg?.message) && CAPAS_EFIMERAS.some((capa) => msg.message[capa]);
  if (tieneCapa) {
    console.log('[ver-cache] view-once entrante:', {
      id,
      detectado: Boolean(efimero),
      type: efimero?.type || null,
      claves: efimero ? Object.keys(efimero.payload || {}) : null,
      url: Boolean(efimero?.payload?.url),
      directPath: Boolean(efimero?.payload?.directPath)
    });
  }
  if (!id || !efimero || !MEDIOS.has(efimero.type)) return false;
  if (!efimero.payload?.url && !efimero.payload?.directPath) {
    console.log('[ver-cache] view-once sin url ni directPath al llegar, no se guarda:', { id, type: efimero.type });
    return false;
  }

  cargar();
  caché.delete(id);
  caché.set(id, {
    type: efimero.type,
    payload: efimero.payload,
    chat: msg.key.remoteJid,
    time: Date.now()
  });
  console.log('[ver-cache] guardado:', { id, type: efimero.type, chat: msg.key.remoteJid, total: caché.size });

  while (caché.size > MAX_ENTRADAS) {
    const masViejo = caché.keys().next().value;
    caché.delete(masViejo);
  }
  guardarEnDisco();
  return true;
};

export const obtenerViewOnce = (id) => {
  if (!id) return null;
  cargar();
  const entrada = caché.get(id);
  if (!entrada) {
    console.log('[ver-cache] sin entrada para id:', id, '| entradas en caché:', caché.size);
    return null;
  }
  if (Date.now() - entrada.time > TTL_MS) {
    caché.delete(id);
    console.log('[ver-cache] entrada expirada:', id);
    return null;
  }
  return entrada;
};
