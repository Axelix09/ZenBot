import { ZenCommand } from '../../lib/core/factory.js';
import { downloadMediaBuffer, stickerFromBuffer } from '../../lib/media/sticker.js';
import { audioOpusDesdeMedia, sendStickerWithAudio, soportaStickerConAudio } from '../../lib/media/audioSticker.js';

const MEDIA_KEYS = ['videoMessage', 'stickerMessage', 'audioMessage', 'imageMessage'];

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
        `> Corré *npm install* para que se aplique el parche.`
      );
    }

    const propio = unwrap(ctx.rawMsg.message);
    const citado = unwrap(findQuoted(ctx.rawMsg.message) || {});

    const clavePropia = MEDIA_KEYS.find((key) => propio[key]);
    const claveCitada = MEDIA_KEYS.find((key) => citado[key]);

    const fuente = clavePropia ? propio : claveCitada ? citado : null;
    const clave = clavePropia || claveCitada;

    if (!fuente) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *MEDIA REQUERIDA*\n\n` +
        `> Respondé a un video con sonido, o a un sticker y mandá el audio 🎧\n` +
        `> *Ejemplo:* video + *${ctx.commandName}*`
      );
    }

    const esVideo = clave === 'videoMessage';
    const esSticker = clave === 'stickerMessage';
    const esAudio = clave === 'audioMessage';

    const otroClave = clavePropia ? claveCitada : clavePropia;
    const otroFuente = clavePropia ? citado : propio;
    const combina = (esSticker && otroClave === 'audioMessage') || (esAudio && otroClave === 'stickerMessage');

    if (!esVideo && !combina) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *NO PUEDO ARMARLO*\n\n` +
        `> Necesito un video con audio, o un sticker más un audio en el mensaje citado 🎬\n` +
        `> Si querés el sticker sin sonido, usá *!s*.`
      );
    }

    await ctx.react('⏳');

    const descargar = async (media, tipo) => {
      try {
        return Buffer.from(await ctx.sock.downloadMedia(media, tipo));
      } catch (error) {
        const buffer = await downloadMediaBuffer(ctx.sock, { key: ctx.rawMsg.key, message: media });
        if (!buffer) throw error;
        return Buffer.from(buffer);
      }
    };

    try {
      let sticker;
      let audio;

      if (esVideo) {
        const video = fuente.videoMessage;
        const segundos = video?.seconds || 0;

        if (segundos > 11) {
          await ctx.react('⚠️');
          return ctx.reply(
            `『 ⚠️ 』 *VIDEO MUY LARGO*\n\n` +
            `> El video tiene que durar menos de 11 segundos 😄`
          );
        }

        const buffer = await descargar(fuente, 'video');
        sticker = await stickerFromBuffer(buffer, { isVideo: true, userName: ctx.rawMsg.pushName || 'Usuario' });
        audio = await audioOpusDesdeMedia(buffer, { ext: '.mp4' });
      } else {
        const stickerFuente = esSticker ? fuente : otroFuente;
        const audioFuente = esAudio ? fuente : otroFuente;

        sticker = await descargar(stickerFuente, 'sticker');
        const audioBuffer = await descargar(audioFuente, 'audio');
        audio = await audioOpusDesdeMedia(audioBuffer, { ext: '.ogg' });
      }

      await sendStickerWithAudio(ctx.sock, ctx.chat, {
        sticker,
        audio,
        quoted: ctx.rawMsg,
        contextInfo: { mentionedJid: [ctx.sender] }
      });

      await ctx.react('✅');
    } catch (error) {
      console.error(`[sa] Error: ${error?.message || error}`);

      const sinFFmpeg = /ffmpeg/i.test(error?.message || '');
      await ctx.react('❌');
      return ctx.reply(
        `『 ❌ 』 *${sinFFmpeg ? 'FFMPEG FALTANTE' : 'ERROR AL CREAR'}*\n\n` +
        `> ${sinFFmpeg ? 'Necesito ffmpeg instalado para sacar el audio del video 😭' : 'No pude armar el sticker con sonido 😭'}\n` +
        `> Probá con otro archivo o usá *!s* para el sticker normal.`
      );
    }
  });
