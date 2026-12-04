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
const TTL_MS = 6 * 60 * 60 * 1000;

const caché = new Map();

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
  if (!id || !efimero || !MEDIOS.has(efimero.type)) return false;
  if (!efimero.payload?.url && !efimero.payload?.directPath) return false;

  caché.delete(id);
  caché.set(id, {
    type: efimero.type,
    payload: efimero.payload,
    chat: msg.key.remoteJid,
    time: Date.now()
  });

  while (caché.size > MAX_ENTRADAS) {
    const masViejo = caché.keys().next().value;
    caché.delete(masViejo);
  }
  return true;
};

export const obtenerViewOnce = (id) => {
  if (!id) return null;
  const entrada = caché.get(id);
  if (!entrada) return null;
  if (Date.now() - entrada.time > TTL_MS) {
    caché.delete(id);
    return null;
  }
  return entrada;
};
