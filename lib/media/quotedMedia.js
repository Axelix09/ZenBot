export const MEDIA_KEYS = ['videoMessage', 'stickerMessage', 'audioMessage', 'imageMessage'];
export const VISUALES = new Set(['stickerMessage', 'imageMessage']);

const ENVOLTORIOS = [
  'ephemeralMessage',
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension',
  'documentWithCaptionMessage',
  'deviceSentMessage',
  'editedMessage',
  'groupStatusMessage',
  'groupStatusMessageV2',
  'associatedChildMessage',
  'audioStickerMessage'
];

export const unwrap = (message) => {
  let current = message;
  for (let i = 0; i < 6 && current; i++) {
    const wrapper = ENVOLTORIOS.find((key) => current[key]?.message);
    if (!wrapper) break;
    current = current[wrapper].message;
  }
  return current || {};
};

/** contextInfo del mensaje (con stanzaId y quotedMessage), sin desenvolver el citado. */
export const findQuotedContext = (message) => {
  const unwrapped = unwrap(message);
  for (const value of Object.values(unwrapped)) {
    if (value && typeof value === 'object' && value.contextInfo?.quotedMessage) {
      return value.contextInfo;
    }
  }
  return null;
};

export const findQuoted = (message) => findQuotedContext(message)?.quotedMessage || null;

export const tipoDe = (fuente) => MEDIA_KEYS.find((clave) => fuente?.[clave]) || null;
export const tipoMedia = (tipo) => tipo.replace('Message', '').toLowerCase();
