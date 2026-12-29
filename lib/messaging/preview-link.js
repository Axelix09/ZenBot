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
    quoted = null,
    mentions = []
  } = options;

  const sourceUrl = url || 'https://whatsapp.com';
  const finalText = URL_RE.test(text) ? text : `${sourceUrl}\n\u200B${text}`;
  const thumbBuffer = await resizeThumbnail(await toBuffer(thumbnail));

  const extendedTextMessage = {
    text: finalText,
    matchedText: sourceUrl,
    canonicalUrl: sourceUrl,
    title,
    description: body,
    previewType: 0,
    thumbnailWidth: THUMB_WIDTH,
    thumbnailHeight: THUMB_HEIGHT,
    contextInfo: { mentionedJid: mentions, groupMentions: [] }
  };

  if (thumbBuffer && typeof sock.waUploadToServer === 'function') {
    const uploaded = await prepareWAMessageMedia(
      { image: thumbBuffer },
      { upload: sock.waUploadToServer, mediaTypeOverride: 'thumbnail-link', mediaUploadTimeoutMs: 30000 }
    ).catch(() => null);
    const imageMessage = uploaded?.imageMessage;
    if (imageMessage?.directPath) {
      extendedTextMessage.jpegThumbnail = imageMessage.jpegThumbnail;
      extendedTextMessage.thumbnailDirectPath = imageMessage.directPath;
      extendedTextMessage.mediaKey = imageMessage.mediaKey;
      extendedTextMessage.mediaKeyTimestamp = imageMessage.mediaKeyTimestamp;
      extendedTextMessage.thumbnailSha256 = imageMessage.fileSha256;
      extendedTextMessage.thumbnailEncSha256 = imageMessage.fileEncSha256;
      imageMessage.height = THUMB_HEIGHT;
      imageMessage.width = THUMB_WIDTH;
      extendedTextMessage.highQualityThumbnail = imageMessage;
    } else {
      extendedTextMessage.jpegThumbnail = thumbBuffer;
    }
  } else if (thumbBuffer) {
    extendedTextMessage.jpegThumbnail = thumbBuffer;
  }

  const message = generateWAMessageFromContent(to, { extendedTextMessage }, {
    userJid: sock.user?.jid || sock.user?.id,
    ...(quoted ? { quoted } : {})
  });

  await sock.relayMessage(to, message.message, { messageId: message.key.id });
  return message;
}
