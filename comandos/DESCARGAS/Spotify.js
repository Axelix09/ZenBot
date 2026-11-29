import axios from 'axios';
import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { ZenConfig } from '../../zen.config.js';
import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { sanitizeFilename } from '../../lib/media/local-document.js';
import { spotidownTrack } from '../../lib/scraping/spotidown.js';

const DOWNLOAD_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MIN_AUDIO_BYTES = 1000;

function isSpotifyTrackUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.hostname.toLowerCase().endsWith('spotify.com') && /^\/track\/[A-Za-z0-9]+/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

function formatCaption(track) {
  const lines = [
    `╔━᳀『 🎵 *${track.name || 'Spotify track'}* 』═᳀`,
    `⌬ *Artista:* ${track.artist || 'Desconocido'}`
  ];
  if (track.album) lines.push(`⌬ *Álbum:* ${track.album}`);
  if (track.duration) lines.push(`⌬ *Duración:* ${track.duration}`);
  if (track.year) lines.push(`⌬ *Lanzamiento:* ${track.year}`);
  lines.push('╚═━═━═━═━═━═━═━═᳀');
  return lines.join('\n');
}

async function downloadMp3(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Spotidown devolvió una URL MP3 inválida.');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('El enlace MP3 de Spotidown no usa HTTP/HTTPS.');
  }

  const response = await axios.get(parsed.href, {
    responseType: 'arraybuffer',
    timeout: 120000,
    maxRedirects: 8,
    headers: { 'User-Agent': DOWNLOAD_UA }
  });
  const audio = Buffer.from(response.data);
  const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
  if (audio.length < MIN_AUDIO_BYTES || contentType.includes('text/html')) {
    throw new Error('Spotidown no devolvió un archivo MP3 válido.');
  }
  return audio;
}

export default new ZenCommand('spotify')
  .addAlias('spoti', 'sp', 'spotifydl')
  .setCooldown(10)
  .setCategory('Descargas')
  .requireRegistration()
  .setUsage('<link de track>')
  .onExecute(async (ctx) => {
    const user = await ctx.getUser();
    const prefix = ZenConfig.prefix;
    const query = ctx.args.join(' ').trim();

    if (!query) {
      await ctx.react('🎵');
      return ctx.reply(
        `『 🎵 』 *SPOTIFY DOWNLOAD*\n\n` +
        `✦ *Uso:* ${prefix}${ctx.commandName} <link de track>\n` +
        `✦ *Costo:* 1 ${ZenConfig.currencies.kogen.emoji}\n` +
        `> _Ejemplo: ${prefix}spotify https://open.spotify.com/track/..._`
      );
    }

    if (!isSpotifyTrackUrl(query)) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *LINK INVÁLIDO*\n\n> Enviá únicamente un enlace de track de Spotify.`);
    }

    if ((user.kogen || 0) < 1) {
      await ctx.react('⚠️');
      return ctx.reply(V.kogen.insufficient('descargar', 1));
    }

    let sent = false;
    try {
      await ctx.react('⏳');
      const track = await spotidownTrack(query);
      if (!track?.mp3) throw new Error('Spotidown no entregó un enlace MP3.');

      const caption = formatCaption(track);
      if (track.cover) {
        try {
          await ctx.sock.sendMessage(ctx.chat, {
            image: await prepareOutboundMedia(track.cover),
            caption
          }, { quoted: ctx.rawMsg });
        } catch (coverError) {
          console.warn('[spotify] No se pudo enviar la portada:', coverError?.message || coverError);
          await ctx.reply(caption);
        }
      } else {
        await ctx.reply(caption);
      }

      const audio = await downloadMp3(track.mp3);
      const title = sanitizeFilename(track.name || 'Spotify Audio');
      const artist = sanitizeFilename(track.artist || 'Unknown Artist');
      await ctx.sock.sendMessage(ctx.chat, {
        document: audio,
        mimetype: 'audio/mpeg',
        fileName: `${title} - ${artist}.mp3`,
        caption: `🎧 *${track.name || 'Spotify Audio'}* — _${track.artist || 'Desconocido'}_`
      }, { quoted: ctx.rawMsg });
      sent = true;

      user.kogen = Math.max(0, (user.kogen || 0) - 1);
      await user.save();
      await ctx.react('✅');
      return ctx.reply(V.kogen.used());
    } catch (error) {
      console.error('[spotify] Error:', error?.stack || error);
      await ctx.react(sent ? '⚠️' : '❌');
      if (sent) return ctx.reply(`『 ⚠️ 』 *ARCHIVO ENVIADO*\n\n> No pude actualizar el saldo. Avisale al dueño para revisar el costo.`);
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> ${error?.message || 'No pude descargar el track. Probá de nuevo.'}`);
    }
  });
