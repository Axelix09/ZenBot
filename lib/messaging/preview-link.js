import { generateWAMessageFromContent, prepareWAMessageMedia } from 'baileys';
import { prepareOutboundMedia } from '../media/outbound-media.js';
import { sharp } from '../media/imaging.js';

const THUMB_WIDTH = 720;
const THUMB_HEIGHT = 480;
const URL_RE = /https?:\/\/[^\s]+/i;

const toBuffer = async (source) => {
  if (!source) return null;
  if (Buffer.isBuffer(source)) return source;
  try {
    const media = await prepareOutboundMedia(source);
    return Buffer.isBuffer(media) ? media : null;
  } catch {
    return null;
  }
};

const resizeThumbnail = async (buffer) => {
  if (!buffer) return null;
  try {
    return await sharp(buffer)
      .resize(THUMB_WIDTH, THUMB_HEIGHT, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: 82 })
      .toBuffer();
  } catch {
    return buffer;
  }
};

export async function sendPreviewLink(sock, to, options = {}) {
  const {
    text = '',
    url = '',
    title = '',
    body = '',
    thumbnail = null,
    quoted = null
  } = options;

  const sourceUrl = url || 'https://whatsapp.com';
  const finalText = URL_RE.test(text) ? text : `${sourceUrl}\n\u200B${text}`;
  const thumbBuffer = await resizeThumbnail(await toBuffer(thumbnail));

  let imageMessage = null;
  if (thumbBuffer && typeof sock.waUploadToServer === 'function') {
    const uploaded = await prepareWAMessageMedia(
      { image: thumbBuffer },
      { upload: sock.waUploadToServer, mediaTypeOverride: 'thumbnail-link', mediaUploadTimeoutMs: 30000 }
    ).catch(() => null);
    imageMessage = uploaded?.imageMessage?.directPath ? uploaded.imageMessage : null;
  }

  const extendedTextMessage = {
    text: finalText,
    matchedText: sourceUrl,
    previewType: 0,
    title,
    description: body,
    ...(imageMessage ? {
      jpegThumbnail: imageMessage.jpegThumbnail,
      thumbnailDirectPath: imageMessage.directPath,
      mediaKey: imageMessage.mediaKey,
      mediaKeyTimestamp: imageMessage.mediaKeyTimestamp,
      thumbnailWidth: imageMessage.width || THUMB_WIDTH,
      thumbnailHeight: imageMessage.height || THUMB_HEIGHT,
      thumbnailSha256: imageMessage.fileSha256,
      thumbnailEncSha256: imageMessage.fileEncSha256
    } : {})
  };

  const message = generateWAMessageFromContent(to, { extendedTextMessage }, {
    userJid: sock.user?.jid || sock.user?.id,
    ...(quoted ? { quoted } : {})
  });

  await sock.relayMessage(to, message.message, { messageId: message.key.id });
  return message;
}
