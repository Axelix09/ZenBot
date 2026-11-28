import { ZenCommand } from '../../lib/core/factory.js';
import { downloadMediaBuffer, stickerFromBuffer } from '../../lib/media/sticker.js';
import { audioOpusDesdeMedia, sendStickerWithAudio, soportaStickerConAudio } from '../../lib/media/audioSticker.js';

const MEDIA_KEYS = ['videoMessage', 'stickerMessage', 'audioMessage', 'imageMessage'];
const VISUALES = new Set(['stickerMessage', 'imageMessage']);
const DURACION_MAXIMA_VIDEO = 11;
const OPERACION_TIMEOUT_MS = 45000;

const conTiempoLimite = (promesa, nombre) => Promise.race([
  promesa,
  new Promise((_, reject) => setTimeout(
    () => reject(new Error(`${nombre} tardó demasiado; intentá con un archivo más corto`)),
    OPERACION_TIMEOUT_MS
  ))
]);

const unwrap = (message) => {
  let current = message;
  for (let i = 0; i < 5 && current; i++) {
    const wrapper = ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'documentWithCaptionMessage']
      .find((key) => current[key]?.message);
    if (!wrapper) break;
    current = current[wrapper].message;
  }
  return current || {};
};

const findQuoted = (message) => {
  const unwrapped = unwrap(message);
  for (const value of Object.values(unwrapped)) {
    if (value && typeof value === 'object' && value.contextInfo?.quotedMessage) {
      return value.contextInfo.quotedMessage;
    }
  }
  return null;
};

const tipoDe = (fuente) => MEDIA_KEYS.find((clave) => fuente?.[clave]) || null;
const tipoMedia = (tipo) => tipo.replace('Message', '').toLowerCase();

export default new ZenCommand('sa')
  .addAlias('saudio', 'figusonido', 'stickeraudio')
  .setCooldown(5)
  .setCategory('convertidores')
  .requireRegistration()
  .onExecute(async (ctx) => {
    if (!soportaStickerConAudio()) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *SOPORTE FALTANTE*\n\n` +
        `> Tu Baileys no tiene el campo de audio en los stickers 😕\n` +
        `> Ejecutá *node tools/parche-sticker-audio.mjs* y reiniciá el bot.`
      );
    }

    const propio = unwrap(ctx.rawMsg.message);
    const citado = unwrap(findQuoted(ctx.rawMsg.message) || {});
    const fuentes = [
      { tipo: tipoDe(propio), media: propio },
      { tipo: tipoDe(citado), media: citado }
    ].filter((fuente) => fuente.tipo);

    if (!fuentes.length) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *MEDIA REQUERIDA*\n\n` +
        `> Mandá un video con sonido, o un sticker o imagen con un audio citado 🎧\n` +
        `> *Ejemplo:* video + *${ctx.commandName}*`
      );
    }

    const visual = fuentes.find((fuente) => VISUALES.has(fuente.tipo));
    const video = fuentes.find((fuente) => fuente.tipo === 'videoMessage');
    const sonido = fuentes.find((fuente) => fuente.tipo === 'audioMessage');
    const embebido = visual?.tipo === 'stickerMessage' && visual.media.stickerMessage?.audioMessage
      ? { tipo: 'audioMessage', media: { audioMessage: visual.media.stickerMessage.audioMessage } }
      : null;

    const fuenteVisual = visual || video;
    const fuenteSonido = sonido || embebido || video;

    if (!fuenteVisual) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *FALTA EL STICKER*\n\n` +
        `> Respondé a un sticker o imagen con un audio 😅`
      );
    }

    if (!fuenteSonido) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *FALTA EL AUDIO*\n\n` +
        `> Respondé a un audio para darle sonido al sticker 🎧\n` +
        `> Si querés el sticker solo, usá *!s*.`
      );
    }

    if (fuenteVisual.tipo === 'videoMessage' && (fuenteVisual.media.videoMessage?.seconds || 0) > DURACION_MAXIMA_VIDEO) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *VIDEO MUY LARGO*\n\n` +
        `> El video tiene que durar menos de ${DURACION_MAXIMA_VIDEO} segundos 😄`
      );
    }

    await ctx.react('⏳');

    const descargar = async ({ tipo, media }) => {
      try {
        return Buffer.from(await conTiempoLimite(
          ctx.sock.downloadMedia(media, tipoMedia(tipo)),
          'La descarga'
        ));
      } catch (error) {
        const buffer = await conTiempoLimite(
          downloadMediaBuffer(ctx.sock, { key: ctx.rawMsg.key, message: media }),
          'La descarga'
        );
        if (!buffer) throw error;
        return Buffer.from(buffer);
      }
    };

    try {
      const origen = await descargar(fuenteVisual);
      const bufferAudio = fuenteSonido === fuenteVisual ? origen : await descargar(fuenteSonido);

      const sticker = fuenteVisual.tipo === 'stickerMessage'
        ? origen
        : await conTiempoLimite(
          stickerFromBuffer(origen, { isVideo: fuenteVisual.tipo === 'videoMessage', userName: ctx.rawMsg.pushName || 'Usuario' }),
          'La conversión del sticker'
        );

      const audio = await conTiempoLimite(
        audioOpusDesdeMedia(bufferAudio, { ext: fuenteSonido.tipo === 'audioMessage' ? '.ogg' : '.mp4' }),
        'La conversión del audio'
      );

      await conTiempoLimite(sendStickerWithAudio(ctx.sock, ctx.chat, {
        sticker,
        audio,
        animated: fuenteVisual.tipo === 'videoMessage',
        quoted: ctx.rawMsg,
        contextInfo: { mentionedJid: [ctx.sender] }
      }), 'El envío del sticker');

      await ctx.react('✅');
    } catch (error) {
      console.error(`[sa] Error: ${error?.message || error}`);

      const mensaje = String(error?.message || '');
      const sinFFmpeg = /ffmpeg/i.test(mensaje);
      const sinAudio = /vacío|empty|does not contain any stream/i.test(mensaje);

      await ctx.react('❌');
      return ctx.reply(
        `『 ❌ 』 *${sinFFmpeg ? 'FFMPEG FALTANTE' : sinAudio ? 'SIN AUDIO' : 'ERROR AL CREAR'}*\n\n` +
        `> ${sinFFmpeg
          ? 'Necesito ffmpeg instalado para sacar el audio 😭'
          : sinAudio
            ? 'Ese archivo no tiene pista de audio 😕 Probá con un video con sonido o usá *!s*.'
            : 'No pude armar el sticker con sonido 😭'}\n` +
        (sinFFmpeg || sinAudio ? '' : `> Probá con otro archivo o usá *!s* para el sticker normal.`)
      );
    }
  });
