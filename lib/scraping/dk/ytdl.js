/*
 * © Created by AxelDev09 🔥
 * Port ESM del scraper principal de DK (ytdl-core) para ZenBot.
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import NodeID3 from 'node-id3';

const YOUTUBE_ID = /(?:youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/i;
let modulePromise;
let clientPromise;

async function loadClient() {
  if (!modulePromise) modulePromise = import('@distube/ytdl-core');
  const api = await modulePromise;
  if (!clientPromise) {
    clientPromise = (async () => {
      const cookie = String(process.env.YT_COOKIE || '').trim();
      if (!cookie) return new api.Ytdl({ lang: 'es', country: 'AR' });
      try {
        return new api.Ytdl({ lang: 'es', country: 'AR', cookie });
      } catch (error) {
        console.warn(`[ytdl] YT_COOKIE inválida; sigo sin cookie: ${error?.message || error}`);
        return new api.Ytdl({ lang: 'es', country: 'AR' });
      }
    })();
  }
  return { api, yt: await clientPromise };
}

async function fetchBuffer(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`No se pudo descargar la imagen (HTTP ${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

function videoUrl(input) {
  const value = String(input || '').trim();
  if (!value) throw new Error('Debes indicar una URL o un ID de YouTube.');
  const id = /^[\w-]{11}$/.test(value) ? value : value.match(YOUTUBE_ID)?.[1];
  if (!id) throw new Error('La URL o el ID de YouTube no son válidos.');
  return `https://www.youtube.com/watch?v=${id}`;
}

function thumbnailOf(item) {
  const thumbnails = item?.thumbnails;
  if (Array.isArray(thumbnails) && thumbnails.length) return thumbnails.at(-1)?.url || thumbnails[0]?.url || '';
  return item?.thumbnail?.url || item?.thumbnail || item?.image || '';
}

function durationLabel(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = Math.floor(total % 60);
  return [hours, minutes, secs].map((part, index) => index === 0 && !hours ? String(part) : String(part).padStart(2, '0')).join(':');
}

function mapSearchResult(item) {
  const id = item?.id || item?.videoId;
  if (!id) return null;
  const seconds = Number(item.lengthSeconds ?? item.duration?.seconds ?? 0);
  const author = item.author?.name || item.author || item.channel?.name || '';
  return {
    id,
    url: item.url || `https://www.youtube.com/watch?v=${id}`,
    title: item.title || 'Video sin título',
    artist: author,
    album: '',
    image: thumbnailOf(item),
    thumbnail: thumbnailOf(item),
    views: Number(item.viewCount ?? item.views ?? 0),
    duration: { seconds, label: durationLabel(seconds) },
    lengthSeconds: seconds
  };
}

function formatHeight(format) {
  return Number(format?.height || String(format?.qualityLabel || '').match(/\d+/)?.[0] || 0);
}

function formatScore(format) {
  return formatHeight(format) * 1_000_000 + Number(format.bitrate || format.audioBitrate || 0);
}

function bestFormat(formats, predicate, score = formatScore) {
  return formats.filter((format) => format.url && !format.isDrm && predicate(format))
    .sort((a, b) => score(b) - score(a))[0];
}

function availableMp4Qualities(formats) {
  const hasAudio = formats.some((format) => format.url && !format.isDrm && format.hasAudio &&
    !format.hasVideo && ['mp4', 'm4a'].includes(format.container));
  const byHeight = new Map();
  for (const format of formats) {
    if (!format.url || format.isDrm || !format.hasVideo || format.container !== 'mp4') continue;
    if (!format.hasAudio && !hasAudio) continue;
    const height = formatHeight(format);
    if (!height) continue;
    const current = byHeight.get(height);
    if (!current || (format.hasAudio && !current.hasAudio) ||
        (format.hasAudio === current.hasAudio && formatScore(format) > formatScore(current))) {
      byHeight.set(height, format);
    }
  }
  return [...byHeight.entries()].sort(([a], [b]) => b - a).map(([height, format]) => ({
    height,
    label: format.qualityLabel || `${height}p`,
    itag: format.itag
  }));
}

async function muxVideoAudio(videoPath, audioPath, outputPath) {
  await new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', [
      '-nostdin', '-hide_banner', '-loglevel', 'error', '-y',
      '-i', videoPath, '-i', audioPath,
      '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k',
      '-movflags', '+faststart', '-shortest', outputPath
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-4000); });
    child.once('error', (error) => reject(new Error(`No se pudo ejecutar FFmpeg para unir el video: ${error.message}`)));
    child.once('close', (code) => code === 0
      ? resolve()
      : reject(new Error(`FFmpeg no pudo unir los streams (código ${code}): ${stderr.trim()}`)));
  });
}

async function transcodeToMp3(stream, destination) {
  await new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', [
      '-nostdin', '-hide_banner', '-loglevel', 'error', '-y',
      '-i', 'pipe:0', '-vn', '-ar', '44100', '-ac', '2',
      '-b:a', '128k', '-codec:a', 'libmp3lame', '-q:a', '5', '-f', 'mp3', destination
    ], { stdio: ['pipe', 'ignore', 'pipe'] });
    let stderr = '';
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      stream.destroy();
      child.kill('SIGKILL');
      reject(error);
    };
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-4000); });
    child.once('error', (error) => fail(new Error(`No se pudo ejecutar FFmpeg: ${error.message}`)));
    child.once('close', (code) => {
      if (settled) return;
      if (code !== 0) return fail(new Error(`FFmpeg terminó con código ${code}: ${stderr.trim()}`));
      settled = true;
      resolve();
    });
    child.stdin.once('error', (error) => {
      if (error.code !== 'EPIPE') fail(error);
    });
    stream.once('error', fail);
    stream.pipe(child.stdin);
  });
}

class YT {
  static isYTUrl(input) {
    return typeof input === 'string' && YOUTUBE_ID.test(input);
  }

  static getVideoID(input) {
    const match = String(input || '').match(YOUTUBE_ID);
    if (!match) throw new Error('No es una URL de YouTube válida.');
    return match[1];
  }

  static async search(query, options = {}) {
    if (!String(query || '').trim()) return [];
    const { yt } = await loadClient();
    const results = await yt.search(String(query), { limit: options.limit || 5 });
    return results.map(mapSearchResult).filter(Boolean);
  }

  static async searchTrack(query) {
    const results = await this.search(query, { limit: 5 });
    return results.map((item) => ({ ...item, isYtMusic: false }));
  }

  static async getMp4Options(query) {
    const { yt } = await loadClient();
    const url = videoUrl(query);
    const info = await yt.getInfo(url);
    const details = info.videoDetails;
    const qualities = availableMp4Qualities(info.formats || []);
    if (!qualities.length) throw new Error('YouTube no ofreció calidades MP4 compatibles para este video.');
    return {
      id: this.getVideoID(url),
      url,
      title: details.title,
      channel: details.author?.name || '',
      duration: details.lengthSeconds,
      qualities
    };
  }

  static async WriteTags(filePath, metadata = {}) {
    const tags = {
      title: metadata.Title,
      artist: metadata.Artist,
      originalArtist: metadata.Artist,
      album: metadata.Album,
      year: metadata.Year || ''
    };
    if (metadata.Image) {
      tags.image = {
        mime: 'jpeg',
        type: { id: 3, name: 'front cover' },
        imageBuffer: await fetchBuffer(metadata.Image),
        description: `Cover of ${metadata.Title || 'audio'}`
      };
    }
    const success = NodeID3.write(tags, filePath);
    if (!success) throw new Error('No se pudieron escribir las etiquetas ID3.');
  }

  static async downloadMusic(query) {
    const results = Array.isArray(query) ? query : await this.searchTrack(query);
    if (!results?.length) throw new Error('No se encontraron canciones para esa búsqueda.');
    return this.mp3(results[0].url, {
      Title: results[0].title,
      Artist: results[0].artist,
      Album: results[0].album,
      Image: results[0].image
    }, true);
  }

  static async mp4(query, quality = 134) {
    const { yt } = await loadClient();
    const url = videoUrl(query);
    const info = await yt.getInfo(url);
    const details = info.videoDetails;
    const formats = info.formats || [];
    const metadata = {
      title: details.title,
      thumb: details.thumbnails?.at(-1),
      date: details.publishDate,
      duration: details.lengthSeconds,
      channel: details.author?.name || '',
      description: details.description
    };
    const requested = Number(String(quality).replace(/p$/i, ''));
    const isResolutionRequest = Number.isFinite(requested) && requested > 0 && requested !== 134 && requested < 1000;
    const progressiveFormats = formats.filter((format) => format.hasVideo && format.hasAudio && format.container === 'mp4');
    let progressive;
    let videoFormat;
    if (isResolutionRequest) {
      progressive = bestFormat(progressiveFormats, (format) => formatHeight(format) === requested);
      if (!progressive) {
        videoFormat = bestFormat(formats, (format) => format.hasVideo && !format.hasAudio &&
          format.container === 'mp4' && formatHeight(format) === requested);
      }
      if (!progressive && !videoFormat) {
        throw new Error(`La calidad ${requested}p ya no está disponible para este video.`);
      }
    } else {
      progressive = progressiveFormats.find((format) => format.itag === requested && format.url && !format.isDrm) ||
        bestFormat(progressiveFormats, () => true);
    }
    if (progressive) {
      return { ...metadata, quality: progressive.qualityLabel || `${formatHeight(progressive)}p`, contentLength: progressive.contentLength, videoUrl: progressive.url };
    }

    // YouTube suele separar video y audio en streams adaptativos; FFmpeg los une.
    if (!videoFormat) {
      videoFormat = bestFormat(formats, (format) => format.hasVideo && !format.hasAudio && format.container === 'mp4');
    }
    const audioFormat = bestFormat(
      formats,
      (format) => format.hasAudio && !format.hasVideo && ['mp4', 'm4a'].includes(format.container),
      (format) => Number(format.audioBitrate || format.bitrate || 0)
    );
    if (!videoFormat || !audioFormat) {
      throw new Error('YouTube no ofreció streams MP4 compatibles para unir el video y el audio.');
    }

    const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'zen-dk-playvid-'));
    const videoPath = path.join(tempDir, 'video.mp4');
    const audioPath = path.join(tempDir, 'audio.m4a');
    const outputPath = path.join(tempDir, 'playvid.mp4');
    try {
      await Promise.all([
        pipeline(yt.download(info, { format: videoFormat }), fs.createWriteStream(videoPath)),
        pipeline(yt.download(info, { format: audioFormat }), fs.createWriteStream(audioPath))
      ]);
      await muxVideoAudio(videoPath, audioPath, outputPath);
      const stat = await fsp.stat(outputPath);
      if (!stat.size) throw new Error('FFmpeg generó un archivo MP4 vacío.');
      return { ...metadata, quality: videoFormat.qualityLabel || `${formatHeight(videoFormat)}p`, contentLength: stat.size, path: outputPath, tempDir };
    } catch (error) {
      await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
      throw error;
    }
  }

  static async mp3(url, metadata = {}, autoWriteTags = false) {
    const { api, yt } = await loadClient();
    const normalizedUrl = videoUrl(url);
    const info = await yt.getInfo(normalizedUrl);
    const details = info.videoDetails;
    const outputDir = path.join(os.tmpdir(), 'zenbot-dk-audio');
    await fsp.mkdir(outputDir, { recursive: true });
    const outputPath = path.join(outputDir, `${randomBytes(8).toString('hex')}.mp3`);
    const stream = yt.download(info, {
      quality: api.Quality.HighestAudio,
      filter: { hasAudio: true, hasVideo: false }
    });
    try {
      await transcodeToMp3(stream, outputPath);
      if (Object.keys(metadata).length) await this.WriteTags(outputPath, metadata);
      if (autoWriteTags) {
        await this.WriteTags(outputPath, {
          Title: details.title,
          Artist: details.author?.name,
          Album: details.author?.name,
          Year: details.publishDate?.slice(0, 4),
          Image: thumbnailOf(details)
        });
      }
      return {
        meta: {
          title: details.title,
          channel: details.author?.name || '',
          seconds: details.lengthSeconds,
          image: thumbnailOf(details),
          url: details.url || normalizedUrl,
          views: details.viewCount
        },
        path: outputPath,
        size: (await fsp.stat(outputPath)).size,
        mimetype: 'audio/mpeg'
      };
    } catch (error) {
      await fsp.rm(outputPath, { force: true }).catch(() => {});
      throw error;
    }
  }
}

export default YT;
export { YT, bestFormat, availableMp4Qualities };
