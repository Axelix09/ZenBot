import { statSync } from 'node:fs';
import { downloadToRuntimeFile } from '../runtime/download-file.js';
import { igDownload as igDownloadLocal, igStalk as igStalkLocal } from '../scraping/instagram.js';
import { tiktokDownload as tiktokDownloadLocal } from '../scraping/tiktok.js';
import { twtDownload as twtDownloadLocal } from '../scraping/twitter.js';
import { an1Search as an1SearchLocal, an1Download as an1DownloadLocal } from '../scraping/an1.js';
import { apkSearch as apkSearchLocal, apkInfo as apkInfoLocal } from '../scraping/apk.js';
import { deezerSearch as deezerSearchLocal, deezerDownload as deezerDownloadLocal } from '../scraping/deezer.js';
import { mediafireInfo as mediafireInfoLocal } from '../scraping/mediafire.js';
import { threadsDownload as threadsDownloadLocal } from '../scraping/threads.js';
import { asArray, firstUrl, withBackup } from './lux-helpers.js';
import { http, lux } from './lux-client.js';
import { facebookDownload, gdriveInfo, igStalkViaLux, instagramDownloadViaLux, mediafireInfoViaLux, pinterestDownload, threadsDownloadViaLux, tiktokDownloadViaLux, twitterDownloadViaLux } from './lux-social.js';
import { youtubeMediaViaLux } from './lux-youtube.js';
import { tiktokDownloadViaTikwm, imageSearchLocal, lyricsSearchLocal, tiktokStalkLocal, wallpaperSearchLocal } from './lux-locals.js';
import { an1DownloadViaLux, an1SearchViaLux, aptoideInfoViaLux, aptoideSearchViaLux, deezerDownloadViaLux, deezerSearchViaLux, giphySearchViaLux, lyricsSearchViaLux, tiktokSearchViaLux, tiktokStalkViaLux } from './lux-media.js';

export const tiktokDownload = withBackup(tiktokDownloadViaLux, tiktokDownloadViaTikwm);
export const igStalk = withBackup(igStalkViaLux, igStalkLocal);
export const instagramDownload = withBackup(instagramDownloadViaLux, igDownloadLocal);
export const twitterDownload = withBackup(twitterDownloadViaLux, twtDownloadLocal);
export const tiktokSearch = withBackup(tiktokSearchViaLux);
export const tiktokStalk = withBackup(tiktokStalkViaLux, tiktokStalkLocal);
export const lyricsSearch = withBackup(lyricsSearchViaLux, lyricsSearchLocal);
export const imageSearch = withBackup(giphySearchViaLux, imageSearchLocal);
export const giphySearch = imageSearch;
export const wallpaperSearch = withBackup(
  (query) => lux('/api/search/pinterest', { query }).then((items) => asArray(items)
    .map((item) => ({ image: firstUrl(item.image, item.thumb, item.url), title: item.title || '' }))
    .filter((item) => item.image)),
  wallpaperSearchLocal
);
export const youtubeMedia = withBackup(youtubeMediaViaLux);

export const threadsDownload = withBackup(threadsDownloadViaLux, threadsDownloadLocal);

export const mediafireInfo = withBackup(mediafireInfoViaLux, async (url) => {
  const local = await mediafireInfoLocal(url);
  return { ...local, name: local.name || local.filename, download: local.download || local.link };
});

export const an1Search = withBackup(an1SearchViaLux, an1SearchLocal);
export const an1Download = withBackup(an1DownloadViaLux, an1DownloadLocal);
export const aptoideSearch = withBackup(aptoideSearchViaLux);
export const aptoideInfo = withBackup(aptoideInfoViaLux);

const toApp = (item) => ({
  pkg: item.id || item.pkg,
  name: item.title || item.name,
  developer: item.developer || '',
  icon: item.thumb || item.icon || null,
  date: item.updated || '',
  dlUrl: item.download || null
});

export const apkSearch = withBackup(
  (query, limit = 5) => lux('/api/aptoide/search', { query }).then((items) => asArray(items).slice(0, limit).map(toApp)),
  apkSearchLocal
);

export const apkInfo = withBackup(
  async (pkg) => {
    const item = await lux('/api/aptoide/info', { query: pkg });
    if (!item?.download) throw new Error('LuxInfinity no devolvió el APK');
    return {
      name: item.title,
      developer: item.developer || '',
      version: item.version || null,
      size: item.size || null,
      icon: item.thumb || null,
      download: item.download
    };
  },
  apkInfoLocal
);

const toTrack = (item) => ({
  id: item.id,
  title: item.title,
  artist: { name: item.artist },
  album: { title: item.album },
  duration: item.duration,
  cover: item.cover || item.coverHd || null,
  preview: item.preview || null
});

export const deezerSearch = withBackup(
  (query, limit = 10) => lux('/api/search/deezer', { query }).then((items) => asArray(items).slice(0, limit).map(toTrack)),
  deezerSearchLocal
);

export const deezerDownload = withBackup(
  async (trackId) => {
    const data = await lux('/api/deezer', { query: String(trackId) });
    const url = firstUrl(data.mp3, data.download, data.url);
    if (!url) throw new Error('LuxInfinity no devolvió el audio de Deezer');

    const { data: audio } = await http.get(url, { responseType: 'arraybuffer', timeout: 120000 });
    const buffer = Buffer.from(audio);
    return { buffer, size: buffer.length, mimeType: 'audio/mpeg', ext: 'mp3' };
  },
  deezerDownloadLocal
);

export const igDownload = instagramDownload;
export const twtDownload = twitterDownload;
export const fgetDownload = facebookDownload;

export async function gdriveDownload(url, { maxBytes } = {}) {
  const info = await gdriveInfo(url);
  if (!info.file.url) throw new Error('LuxInfinity no devolvió el enlace de Google Drive');
  if (maxBytes && info.file.size && info.file.size > maxBytes) return { tooLarge: true, size: info.file.size, name: info.name };

  const path = await downloadToRuntimeFile(info.file.url, {
    prefix: 'gdrive',
    extension: info.file.extension,
    timeout: 300000,
    minBytes: 100
  });

  return { path, size: statSync(path).size, contentType: info.file.contentType, name: info.name };
}

export const pinvid = async (url) => {
  const pin = await pinterestDownload(url);
  return pin.video ? [{ video: pin.video, image: pin.image, title: pin.title }] : [];
};

export default {
  tiktok: tiktokDownload,
  igdl: instagramDownload,
  twitter: twitterDownload,
  fbdl: facebookDownload,
  gdrive: gdriveInfo,
  ttsearch: tiktokSearch,
  ttstalk: tiktokStalk,
  gimage: giphySearch,
  lyrics: lyricsSearch,
  wallpaper: giphySearch
};
