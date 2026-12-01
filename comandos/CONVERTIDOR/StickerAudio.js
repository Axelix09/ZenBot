import { ZenCommand } from '../../lib/core/factory.js';
import { downloadMediaBuffer, stickerFromBuffer } from '../../lib/media/sticker.js';
import { audioOpusDesdeMedia, DURACION_MAXIMA, duracionDeMedia, duracionDeWebp, esWebpAnimado, sendStickerWithAudio, soportaStickerConAudio } from '../../lib/media/audioSticker.js';
import { findQuoted, tipoDe, tipoMedia, unwrap, VISUALES } from '../../lib/media/quotedMedia.js';

const OPERACION_TIMEOUT_MS = 45000;

const conTiempoLimite = (promesa, nombre) => Promise.race([
  promesa,
  new Promise((_, reject) => setTimeout(
    () => reject(new Error(`${nombre} tardó demasiado; intentá con un archivo más corto`)),
    OPERACION_TIMEOUT_MS
  ))
]);

export default new ZenCommand('sa')
  .addAlias('saudio', 'figusonido', 'stickeraudio')
  .setCooldown(3)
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

    if (fuenteVisual.tipo === 'videoMessage' && (fuenteVisual.media.videoMessage?.seconds || 0) > DURACION_MAXIMA) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *VIDEO MUY LARGO*\n\n` +
        `> El video no puede superar los ${DURACION_MAXIMA} segundos 😄`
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
      const [origen, otroAudio] = await Promise.all([
        descargar(fuenteVisual),
        fuenteSonido === fuenteVisual ? Promise.resolve(null) : descargar(fuenteSonido)
      ]);
      const bufferAudio = otroAudio || origen;

      // Sticker y audio tienen que durar lo mismo: si no, el clip se corta o
      // queda desincronizado al repegar el sticker.
      const segundosVideo = fuenteVisual.tipo === 'videoMessage'
        ? Number(fuenteVisual.media.videoMessage?.seconds) || null
        : null;
      const segundosAudio = await conTiempoLimite(duracionDeMedia(bufferAudio), 'La lectura del audio')
        .catch(() => null);
      const objetivo = Math.min(
        segundosAudio || DURACION_MAXIMA,
        segundosVideo || DURACION_MAXIMA,
        DURACION_MAXIMA
      );

      // Un sticker animado se reutiliza tal cual; una imagen se anima para que
      // WhatsApp reproduzca el audio (con una imagen quieta no suena).
      const yaAnimado = fuenteVisual.tipo === 'stickerMessage' && esWebpAnimado(origen);
      const sticker = yaAnimado
        ? origen
        : await conTiempoLimite(
          stickerFromBuffer(origen, {
            isVideo: fuenteVisual.tipo === 'videoMessage',
            userName: ctx.rawMsg.pushName || 'Usuario',
            durationSeconds: objetivo,
            forceAnimated: true
          }),
          'La conversión del sticker'
        );

      const duracionSticker = (await duracionDeWebp(sticker).catch(() => null)) || objetivo;
      const { audio } = await conTiempoLimite(
        audioOpusDesdeMedia(bufferAudio, { duracion: duracionSticker }),
        'La conversión del audio'
      );

      await conTiempoLimite(sendStickerWithAudio(ctx.sock, ctx.chat, {
        sticker,
        audio,
        animated: esWebpAnimado(sticker),
        seconds: duracionSticker,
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
