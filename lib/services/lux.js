export * from './scrapers.js';

import { youtubeDownload } from '../scraping/youtube.js';

export async function youtubeMedia(query, { type = 'video', quality } = {}) {
  const data = await youtubeDownload(query, type === 'audio' ? 'audio' : 'video', quality || 'best');
  const url = data?.url || data?.download || data?.direct || null;
  if (!url && !data?.filePath) throw new Error('YouTube no devolvió el enlace de descarga');
  return {
    url: url || null,
    filePath: data.filePath || null,
    tempDir: data.tempDir || null,
    title: data.title || 'YouTube Media',
    duration: data.duration || '-',
    thumbnail: data.thumb || null,
    quality: data.quality || null,
    extension: data.ext || (type === 'audio' ? 'm4a' : 'mp4'),
    mime: data.mime || null,
    downloadHeaders: data.headers || null,
    source: data.source || null
  };
}
