import axios from 'axios';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { sanitizeFilename } from '../../lib/media/local-document.js';
import { spotidownTrack } from '../../lib/scraping/spotidown.js';
import { dkSpotifyDlDownload, dkSpotifySearch } from '../../lib/services/lux.js';
import { enviarAudioDocumentoRemoto } from '../../lib/media/enviar-red.js';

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
    `🎵 *${track.name || 'Spotify track'}*`,
    `‣ *Artista:* ${track.artist || 'Desconocido'}`
  ];
  if (track.album) lines.push(`‣ *Álbum:* ${track.album}`);
  if (track.duration) lines.push(`‣ *Duración:* ${track.duration}`);
  if (track.year) lines.push(`‣ *Lanzamiento:* ${track.year}`);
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
    headers: { 'User-Agent': DOWNLOAD_UA, Referer: 'https://www.spotify-downloader.net/' }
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
  .setCooldown(7)
  .setCategory('Descargas')
  .setUsage('<link de track o nombre de canción>')
  .onExecute(async (ctx) => {
    const prefix = ZenConfig.prefix;
    const query = ctx.args.join(' ').trim();

    if (!query) {
      await ctx.react('🎵');
      return ctx.reply(
        `🎵 *SPOTIFY DOWNLOAD*\n\n` +
        `‣ *Uso:* ${prefix}${ctx.commandName} <link de track o nombre>\n` +
        `> _Ejemplos: ${prefix}spotify https://open.spotify.com/track/..._\n` +
        `> _         ${prefix}spotify sia snowman_`
      );
    }

    let trackUrl = query;
    let trackMeta = null;
    if (!isSpotifyTrackUrl(query)) {
      try {
        const results = await dkSpotifySearch(query, 1);
        const found = results[0];
        if (!found?.url) throw new Error('sin_resultados');
        trackUrl = found.url;
        trackMeta = found;
      } catch {
        await ctx.react('⚠️');
        return ctx.reply(`⚠️ *SIN RESULTADOS*\n\n> No encontré esa canción en Spotify. Probá con otro nombre o enviá un enlace de track.`);
      }
    }

    let sent = false;
    try {
      await ctx.react('⏳');
      let track = null;
      try {
        const items = await dkSpotifyDlDownload(trackUrl, 1);
        const item = items[0];
        if (item?.url) {
          track = {
            name: item.title,
            artist: item.artist,
            album: item.album,
            duration: item.duration,
            cover: item.thumb,
            mp3: item.url,
            source: 'dk'
          };
        }
      } catch (dkError) {
        console.warn(`[spotify] DK falló; uso Spotidown: ${dkError?.message || dkError}`);
      }
      if (!track) {
        track = await spotidownTrack(trackUrl);
        if (track) track.source = 'spotidown';
      }
      if (trackMeta) {
        track ||= {};
        track.name ||= trackMeta.title;
        track.artist ||= trackMeta.artist;
        track.album ||= trackMeta.album;
        track.cover ||= trackMeta.thumb;
      }
      if (!track?.mp3) throw new Error('El scraper no entregó un enlace MP3.');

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

      const audio = await downloadMp3(track.mp3).catch(() => null);
      const title = sanitizeFilename(track.name || 'Spotify Audio');
      const artist = sanitizeFilename(track.artist || 'Unknown Artist');
      if (audio) {
        await ctx.sock.sendMessage(ctx.chat, {
          document: audio,
          mimetype: 'audio/mpeg',
          fileName: `${title} - ${artist}.mp3`,
          caption: `🎧 *${track.name || 'Spotify Audio'}* — _${track.artist || 'Desconocido'}_`
        }, { quoted: ctx.rawMsg });
      } else {
        await enviarAudioDocumentoRemoto(ctx, track.mp3, {
          fileName: `${title} - ${artist}.mp3`,
          caption: `🎧 *${track.name || 'Spotify Audio'}* — _${track.artist || 'Desconocido'}_`
        });
      }
      sent = true;

      await ctx.react('✅');
    } catch (error) {
      console.error('[spotify] Error:', error?.stack || error);
      await ctx.react(sent ? '⚠️' : '❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> ${error?.message || 'No pude descargar el track. Probá de nuevo.'}`);
    }
  });
