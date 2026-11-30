// Utilidades compartidas para leer el media citado de un mensaje.
export const MEDIA_KEYS = ['videoMessage', 'stickerMessage', 'audioMessage', 'imageMessage'];
export const VISUALES = new Set(['stickerMessage', 'imageMessage']);

export const unwrap = (message) => {
  let current = message;
  for (let i = 0; i < 5 && current; i++) {
    const wrapper = ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'documentWithCaptionMessage']
      .find((key) => current[key]?.message);
    if (!wrapper) break;
    current = current[wrapper].message;
  }
  return current || {};
};

export const findQuoted = (message) => {
  const unwrapped = unwrap(message);
  for (const value of Object.values(unwrapped)) {
    if (value && typeof value === 'object' && value.contextInfo?.quotedMessage) {
      return value.contextInfo.quotedMessage;
    }
  }
  return null;
};

export const tipoDe = (fuente) => MEDIA_KEYS.find((clave) => fuente?.[clave]) || null;
export const tipoMedia = (tipo) => tipo.replace('Message', '').toLowerCase();
