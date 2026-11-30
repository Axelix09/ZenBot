import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { findQuoted, unwrap } from '../../lib/media/quotedMedia.js';

const CAPAS = ['viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension'];

const getInnerViewOnce = (message) => {
  if (!message) return null;
  let m = message;
  if (m.ephemeralMessage) m = m.ephemeralMessage.message || m.ephemeralMessage;

  for (const capa of CAPAS) {
    if (m[capa]?.message) {
      const interno = unwrap(m[capa].message);
      const type = Object.keys(interno).find((k) => k.endsWith('Message'));
      if (type) return { type, message: interno };
    }
  }

  const interno = unwrap(m);
  const mtype = Object.keys(interno)[0] || '';
  const innerMsg = interno[mtype];
  if (innerMsg && (innerMsg.viewOnce || innerMsg.viewOnceV2)) {
    return { type: mtype, message: interno };
  }
  return null;
};

export default new ZenCommand('ver')
  .addAlias('verfoto', 'verview', 'verft', 'vervideo', 'vervid', 'veraudio', 'voaudio')
  .setCooldown(2)
  .setCategory('tools')
  .setUsage('Respondé a un mensaje de una sola vez')
  .onExecute(async (ctx) => {
    const citado = unwrap(findQuoted(ctx.rawMsg.message) || {});
    const propio = unwrap(ctx.rawMsg.message);
    const viewOnceObj = getInnerViewOnce(citado) || getInnerViewOnce(propio);

    if (!viewOnceObj) {
      await ctx.react('⚠️');
      return ctx.reply(
        `〖 👁️ 〗 *SIN CONTENIDO EFÍMERO*\n\n` +
        `> Respondé a un mensaje de imagen, video o nota de voz de *una sola vez* para revelarlo 🤔`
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
      const innerType = viewOnceObj.type;
      const mediaMsg = viewOnceObj.message[innerType];
      const mediaType = innerType.replace('Message', '');
      const buffer = Buffer.from(await ctx.sock.downloadMedia(mediaMsg, mediaType));

      if (innerType === 'imageMessage') {
        await ctx.sock.sendMessage(ctx.chat, {
          image: buffer,
          caption: `〖 👁️ 〗 *CONTENIDO REVELADO*\n\n> Esta imagen era de una sola vista 🙂`
        }, { quoted: ctx.rawMsg });
      } else if (innerType === 'videoMessage') {
        await ctx.sock.sendMessage(ctx.chat, {
          video: buffer,
          caption: `〖 👁️ 〗 *CONTENIDO REVELADO*\n\n> Este video era de una sola vista 🙂`
        }, { quoted: ctx.rawMsg });
      } else if (innerType === 'audioMessage') {
        await ctx.sock.sendMessage(ctx.chat, {
          audio: buffer,
          mimetype: mediaMsg.mimetype || 'audio/mpeg',
          ptt: mediaMsg.ptt || false
        }, { quoted: ctx.rawMsg });
      } else if (innerType === 'documentMessage') {
        await ctx.sock.sendMessage(ctx.chat, {
          document: buffer,
          mimetype: mediaMsg.mimetype || 'application/octet-stream',
          fileName: mediaMsg.fileName || 'archivo'
        }, { quoted: ctx.rawMsg });
      } else if (innerType === 'stickerMessage') {
        await ctx.sock.sendMessage(ctx.chat, { sticker: buffer }, { quoted: ctx.rawMsg });
      } else {
        await ctx.react('⚠️');
        return ctx.reply(
          `〖 👁️ 〗 *TIPO NO SOPORTADO*\n\n` +
          `> Ese contenido efímero no lo sé revelar todavía 🤔`
        );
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
