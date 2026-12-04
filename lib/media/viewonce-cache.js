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

const resumenMensaje = (mensaje) => {
  try {
    const texto = JSON.stringify(mensaje);
    return texto.length > 1200 ? `${texto.slice(0, 1200)}...[+${texto.length - 1200} chars]` : texto;
  } catch {
    return null;
  }
};

const cargar = () => {
  if (cargada) return;
  cargada = true;
  try {
    const data = JSON.parse(fs.readFileSync(ARCHIVO, 'utf8'));
    for (const [id, entrada] of Object.entries(data || {})) {
      if (Date.now() - entrada.time <= TTL_MS) caché.set(id, entrada);
    }
    console.log('[ver-cache] iniciada con', caché.size, 'entradas desde disco');
  } catch {
    caché.clear();
    console.log('[ver-cache] iniciada vacía (sin archivo previo)');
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

const contieneEfimero = (valor, profundidad = 0) => {
  if (!valor || typeof valor !== 'object' || profundidad > 8) return false;
  if (CAPAS_EFIMERAS.some((capa) => valor[capa] != null)) return true;
  if (CLAVES.some((clave) => valor[clave]?.viewOnce || valor[clave]?.viewOnceV2)) return true;
  return Object.values(valor).some((hijo) => hijo && typeof hijo === 'object' && !Array.isArray(hijo) && contieneEfimero(hijo, profundidad + 1));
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
  cargar();
  const id = msg?.key?.id;
  const efimero = buscarEfimero(msg?.message);
  const tieneEfimero = contieneEfimero(msg?.message);
  if (tieneEfimero) {
    if (!efimero) {
      console.log('[ver-cache] rastro de view-once que el extractor no procesó:', { id, mensaje: resumenMensaje(msg.message) });
    } else {
      console.log('[ver-cache] view-once entrante:', {
        id,
        type: efimero.type,
        claves: Object.keys(efimero.payload || {}),
        url: Boolean(efimero.payload?.url),
        directPath: Boolean(efimero.payload?.directPath)
      });
    }
  }
  if (!id || !efimero || !MEDIOS.has(efimero.type)) return false;
  if (!efimero.payload?.url && !efimero.payload?.directPath) {
    console.log('[ver-cache] view-once sin url ni directPath al llegar, no se guarda:', { id, type: efimero.type });
    return false;
  }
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

export const obtenerViewOnceEnChat = (chat, type) => {
  cargar();
  let mejor = null;
  for (const entrada of caché.values()) {
    if (entrada.chat !== chat || entrada.type !== type) continue;
    if (Date.now() - entrada.time > TTL_MS) continue;
    if (!mejor || entrada.time > mejor.time) mejor = entrada;
  }
  return mejor;
};
