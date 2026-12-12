import { asArray, extractVideoId, firstUrl, textoDuracion } from './lux-helpers.js';
import { lux } from './lux-client.js';

export async function youtubeMediaViaLux(query, { type = 'video', quality } = {}) {
  const data = await lux('/api/youtube', { query, type, ...(quality ? { quality } : {}) });
  const url = firstUrl(data?.selected?.url, data?.url, data?.download);
  if (!url) throw new Error('LuxInfinity no devolvió el enlace de YouTube');
  const media = data?.media || {};
  return {
    url,
    title: media.title || 'YouTube Media',
    duration: media.duration || '-',
    thumbnail: media.thumbnail || null,
    quality: media.quality || null,
    extension: media.extension || (type === 'audio' ? 'm4a' : 'mp4')
  };
}

export async function youtubeSearch(query) {
  const id = extractVideoId(query);
  if (id) {
    const data = await lux('/api/youtube', { query: `https://youtu.be/${id}`, type: 'video' });
    const media = data?.media || {};
    return {
      id,
      title: media.title || 'YouTube Media',
      duration: textoDuracion(media.duration),
      thumbnail: media.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      channel: media.author || 'YouTube'
    };
  }

  const results = asArray(await lux('/api/search/youtube', { query, limit: 1 }));
  const first = results[0];
  if (!first) throw new Error('sin_resultados');
  const found = extractVideoId(first.url) || first.id;
  return {
    id: found,
    title: first.title || 'YouTube Media',
    duration: textoDuracion(first.duration),
    thumbnail: first.thumb || first.thumbnail || `https://i.ytimg.com/vi/${found}/hqdefault.jpg`,
    channel: first.author?.name || first.channel?.name || first.author || first.channel || 'YouTube'
  };
}
