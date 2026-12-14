import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { shazamRecognize, shazamRecognizeVideo } from '../../lib/services/lux.js';

function esErrorFormato(e) {
  if (e?.formato === true) return true;
  const msg = String(e?.message || e || '').toLowerCase();
  return /ffmpeg|no suitable format reader|unsupported feature|format reader|buffer de (audio|video) v[aá]lido|demasiado corto|no pudo extraer|no está instalado|decode|container|codec/i.test(msg);
}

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

function formatoTrack(t) {
  const lineas = [
    `🎵 *${t.title}*`,
    `👤 ${t.artist || 'Desconocido'}`,
    t.album && `💿 ${t.album}`,
    t.genre && `🎶 ${t.genre}`,
    t.url && `🔗 ${t.url}`
  ].filter(Boolean);
  return lineas.join('\n');
}

export default new ZenCommand('shazamrec')
  .addAlias('shazamid', 'identificarshazam', 'shazamidentify')
  .setCooldown(10)
  .setCategory('Busquedas')
  .setUsage('(responder a audio/video o enviarlo con el comando)')
  .onExecute(async (ctx) => {
    const own = unwrap(ctx.rawMsg.message);
    const quoted = findQuoted(ctx.rawMsg.message);
    const rawSource = (own.audioMessage || own.videoMessage) ? own : (quoted ? unwrap(quoted) : null);

    if (!rawSource) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *MEDIA REQUERIDA*\n\n` +
        `> Enviá un audio o video con el comando, o respondé a uno para identificarlo con Shazam`
      );
    }

    const hasAudio = !!rawSource.audioMessage;
    const hasVideo = !!rawSource.videoMessage;
    if (!hasAudio && !hasVideo) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *AUDIO O VIDEO REQUERIDO*\n\n` +
        `> Enviá o respondé a un audio o video para identificarlo`
      );
    }

    await ctx.react('⏳');
    await ctx.reply(`『 ⏳ 』 *Identificando...*\n\n> Analizando con Shazam 🎶`);

    try {
      const mediaMsg = hasAudio ? rawSource.audioMessage : rawSource.videoMessage;
      const mime = mediaMsg?.mimetype || '';
      const esAudioTag = hasAudio && !/video/i.test(mime);
      // El scraper a veces marca audio como video: si hay audioMessage, priorizamos
      // reconocimiento directo; si no (o si falla), extraemos audio del video.
      const downloadType = hasVideo && !hasAudio ? 'video' : (hasAudio ? 'audio' : 'video');

      let buffer;
      try {
        buffer = Buffer.from(await ctx.sock.downloadMedia(mediaMsg, downloadType));
      } catch (e) {
        buffer = Buffer.from(await ctx.sock.downloadMedia(mediaMsg, hasVideo ? 'video' : 'audio'));
      }
      if (!buffer?.length) throw new Error('No pude descargar el archivo.');

      const intentos = esAudioTag
        ? [() => shazamRecognize(buffer), () => shazamRecognizeVideo(buffer)]
        : [() => shazamRecognizeVideo(buffer), () => shazamRecognize(buffer)];

      let res = null;
      for (const intento of intentos) {
        try {
          res = await intento();
          if (res) break;
        } catch (e) {
          const esUltimo = intento === intentos[intentos.length - 1];
          // Solo reintentamos si el fallo es por formato (el otro método podría manejarlo).
          if (esUltimo || !esErrorFormato(e)) throw e;
        }
      }
      if (!res) {
        await ctx.react('❌');
        return ctx.reply(`『 ❌ 』 *SIN RESULTADO*\n\n> No pude identificar la canción 😢`);
      }
      await ctx.react('✅');
      return ctx.reply(`『 🎵 』 *SHAZAM IDENTIFY*\n\n${formatoTrack(res)}`);
    } catch (e) {
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR*\n\n> ${e?.message || 'No pude identificar la canción ahora 😔'}`);
    }
  });