import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { findQuotedContext } from '../../lib/media/quotedMedia.js';

const CAPAS_EFIMERAS = ['viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension'];
const ENVOLTORIOS = [
  'ephemeralMessage',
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

const contenidoDirecto = (message) => {
  if (!message || typeof message !== 'object') return null;
  const clave = CLAVES.find((k) => message[k] != null);
  return clave ? { type: clave, payload: message[clave] } : null;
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

/**
 * Devuelve el contenido de un mensaje de una sola vez. No se usa `unwrap` para
 * el citado porque borra justamente el envoltorio que hay que detectar.
 */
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

const textoDe = (payload) => payload?.text ?? payload?.caption ?? '';

export default new ZenCommand('ver')
  .addAlias('verfoto', 'verview', 'verft', 'vervideo', 'vervid', 'veraudio', 'voaudio')
  .setCooldown(2)
  .setCategory('tools')
  .setUsage('Respondé a un mensaje de una sola vez')
  .onExecute(async (ctx) => {
    const contexto = findQuotedContext(ctx.rawMsg.message);
    const efimero = buscarEfimero(contexto?.quotedMessage) || buscarEfimero(ctx.rawMsg.message);

    if (!efimero) {
      await ctx.react('⚠️');
      return ctx.reply(
        `〖 👁️ 〗 *SIN CONTENIDO EFÍMERO*\n\n` +
        `> Respondé a un mensaje de imagen, video, audio o texto de *una sola vez* para revelarlo 🤔`
      );
    }

    const ownerJids = ZenConfig.ownerNumbers.map(n => n.replace(/[^0-9]/g, '') + '@s.whatsapp.net');
    if (ownerJids.includes(ctx.quotedParticipant)) {
      await ctx.react('🔒');
      return ctx.reply(
        `〖 🔒 〗 *ACCESO DENEGADO*\n\n` +
        `> No se permite revelar contenido efímero del propietario del bot 😏`
      );
    }

    await ctx.react('👁️');

    try {
      const { type, payload } = efimero;
      const mediaType = type.replace('Message', '').toLowerCase();

      if (type === 'conversation' || type === 'extendedTextMessage') {
        const texto = textoDe(payload);
        if (!texto) throw new Error('el mensaje de texto estaba vacío');

        await ctx.sock.sendMessage(ctx.chat, {
          text: `〖 👁️ 〗 *CONTENIDO REVELADO*\n\n> ${texto}`
        }, { quoted: ctx.rawMsg });
      } else if (type === 'lottieStickerMessage') {
        await ctx.react('⚠️');
        return ctx.reply(
          `〖 👁️ 〗 *TIPO NO SOPORTADO*\n\n` +
          `> Ese contenido efímero no lo sé revelar todavía 🤔`
        );
      } else {
        const buffer = Buffer.from(await ctx.sock.downloadMedia(payload, mediaType));

        if (type === 'imageMessage') {
          await ctx.sock.sendMessage(ctx.chat, {
            image: buffer,
            caption: `〖 👁️ 〗 *CONTENIDO REVELADO*\n\n> Esta imagen era de una sola vista 🙂`
          }, { quoted: ctx.rawMsg });
        } else if (type === 'videoMessage' || type === 'ptvMessage') {
          await ctx.sock.sendMessage(ctx.chat, {
            video: buffer,
            caption: `〖 👁️ 〗 *CONTENIDO REVELADO*\n\n> Este video era de una sola vista 🙂`
          }, { quoted: ctx.rawMsg });
        } else if (type === 'audioMessage') {
          await ctx.sock.sendMessage(ctx.chat, {
            audio: buffer,
            mimetype: payload.mimetype || 'audio/mpeg',
            ptt: payload.ptt || false
          }, { quoted: ctx.rawMsg });
        } else if (type === 'documentMessage') {
          await ctx.sock.sendMessage(ctx.chat, {
            document: buffer,
            mimetype: payload.mimetype || 'application/octet-stream',
            fileName: payload.fileName || 'archivo'
          }, { quoted: ctx.rawMsg });
        } else if (type === 'stickerMessage') {
          await ctx.sock.sendMessage(ctx.chat, { sticker: buffer }, { quoted: ctx.rawMsg });
        } else {
          await ctx.react('⚠️');
          return ctx.reply(
            `〖 👁️ 〗 *TIPO NO SOPORTADO*\n\n` +
            `> Ese contenido efímero no lo sé revelar todavía 🤔`
          );
        }
      }

      await ctx.react('✅');
    } catch (error) {
      console.error(`[ver] Error: ${error?.message || error}`);
      await ctx.react('❌');
      return ctx.reply(
        `〖 ❌ 〗 *ERROR AL RECUPERAR*\n\n` +
        `> No pude recuperar el archivo de una sola vista 😭`
      );
    }
  });
