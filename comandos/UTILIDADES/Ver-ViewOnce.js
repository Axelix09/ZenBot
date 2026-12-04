import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { findQuotedContext } from '../../lib/media/quotedMedia.js';
import { buscarEfimero, obtenerViewOnce, obtenerViewOnceEnChat } from '../../lib/media/viewonce-cache.js';

const textoDe = (payload) => payload?.text ?? payload?.caption ?? '';

const log = (paso, datos) => {
  try {
    console.log(`[ver] ${paso}:`, typeof datos === 'string' ? datos : JSON.stringify(datos));
  } catch (error) {
    console.log(`[ver] ${paso}: <no serializable>`, error?.message);
  }
};

const resumen = (mensaje) => {
  if (!mensaje) return null;
  const texto = JSON.stringify(mensaje);
  return texto.length > 1500 ? `${texto.slice(0, 1500)}...[+${texto.length - 1500} chars]` : texto;
};

const resolverPayload = (efimero, idCitado, chat) => {
  log('payload citado', { type: efimero.type, claves: Object.keys(efimero.payload || {}), url: Boolean(efimero.payload?.url), directPath: Boolean(efimero.payload?.directPath), mediaKey: Boolean(efimero.payload?.mediaKey) });
  if (efimero.payload?.url || efimero.payload?.directPath) return { ...efimero, desdeCaché: false };
  const guardado = obtenerViewOnce(idCitado);
  log('búsqueda en caché', { idCitado, encontrado: Boolean(guardado), typeGuardado: guardado?.type, via });
  let via = 'id';
  if (!guardado || guardado.type !== efimero.type) {
    guardado = obtenerViewOnceEnChat(chat, efimero.type);
    via = 'chat';
  }
  if (!guardado || guardado.type !== efimero.type) return { ...efimero, desdeCaché: false };

  const payload = { ...guardado.payload };
  for (const [clave, valor] of Object.entries(efimero.payload || {})) {
    if (valor !== undefined && valor !== null && valor !== '') payload[clave] = valor;
  }
  return { ...efimero, payload, desdeCaché: true };
};

export default new ZenCommand('ver')
  .addAlias('verfoto', 'verview', 'verft', 'vervideo', 'vervid', 'veraudio', 'voaudio')
  .setCooldown(2)
  .setCategory('tools')
  .setUsage('Respondé a un mensaje de una sola vez')
  .onExecute(async (ctx) => {
    const contexto = findQuotedContext(ctx.rawMsg.message);
    log('contexto citado', { stanzaId: contexto?.stanzaId, participant: contexto?.participant || contexto?.quotedParticipant || null, quotedMessage: resumen(contexto?.quotedMessage), mensajeActual: resumen(ctx.rawMsg.message) });
    const efimero = buscarEfimero(contexto?.quotedMessage) || buscarEfimero(ctx.rawMsg.message);

    if (!efimero) {
      await ctx.react('⚠️');
      return ctx.reply(
        `〖 👁️ 〗 *SIN CONTENIDO EFÍMERO*\n\n` +
        `> Respondé a un mensaje de imagen, video, audio o texto de *una sola vez* para revelarlo`
      );
    }

    const ownerJids = ZenConfig.ownerNumbers.map(n => n.replace(/[^0-9]/g, '') + '@s.whatsapp.net');
    if (ownerJids.includes(ctx.quotedParticipant)) {
      await ctx.react('🔒');
      return ctx.reply(
        `〖 🔒 〗 *ACCESO DENEGADO*\n\n` +
        `> No se permite revelar contenido efímero del propietario del bot`
      );
    }

    await ctx.react('👁️');

    let type = null;
    let payload = null;

    try {
      const resuelto = resolverPayload(efimero, contexto?.stanzaId, ctx.chat);
      type = resuelto.type;
      payload = resuelto.payload;
      const mediaType = type.replace('Message', '').toLowerCase();
      log('descarga', { type, mediaType, desdeCaché: resuelto.desdeCaché, url: payload.url ? `${String(payload.url).slice(0, 60)}...` : null, directPath: payload.directPath || null });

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
          `> Ese contenido efímero no lo sé revelar todavía`
        );
      } else {
        const claveCitado = contexto?.stanzaId
          ? {
              remoteJid: ctx.chat,
              id: contexto.stanzaId,
              fromMe: false,
              ...(ctx.quotedParticipant ? { participant: ctx.quotedParticipant } : {})
            }
          : { ...ctx.rawMsg?.key };
        const buffer = Buffer.from(await ctx.sock.downloadMedia(payload, mediaType, { key: claveCitado }));

        if (type === 'imageMessage') {
          await ctx.sock.sendMessage(ctx.chat, {
            image: buffer,
            caption: `〖 👁️ 〗 *CONTENIDO REVELADO*\n\n> Esta imagen era de una sola vista`
          }, { quoted: ctx.rawMsg });
        } else if (type === 'videoMessage' || type === 'ptvMessage') {
          await ctx.sock.sendMessage(ctx.chat, {
            video: buffer,
            caption: `〖 👁️ 〗 *CONTENIDO REVELADO*\n\n> Este video era de una sola vista`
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
            `> Ese contenido efímero no lo sé revelar todavía`
          );
        }
      }

      await ctx.react('✅');
    } catch (error) {
      console.error('[ver] ERROR COMPLETO:', error);
      if (error?.stack) console.error('[ver] stack:', error.stack);
      log('error', {
        nombre: error?.name,
        mensaje: error?.message,
        statusCode: error?.statusCode ?? error?.status ?? null,
        datos: error?.data ? resumen(error.data) : null,
        payloadUsado: resumen(payload),
        stanzaId: contexto?.stanzaId || null,
        cacheVacia: !obtenerViewOnce(contexto?.stanzaId)
      });
      await ctx.react('❌');
      return ctx.reply(
        `〖 ❌ 〗 *ERROR AL RECUPERAR*\n\n` +
        `> No pude recuperar el archivo de una sola vista\n` +
        `> El bot no tiene guardada la copia de este mensaje\n` +
        `> Solo funciona si el bot estaba activo cuando lo enviaron`
      );
    }
  });
