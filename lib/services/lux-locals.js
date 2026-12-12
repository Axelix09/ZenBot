import axios from 'axios';
import * as cheerio from 'cheerio';
import { tiktokDownload as tiktokDownloadLocal } from '../scraping/tiktok.js';
import { UA, abbr, asArray, firstUrl, isUrl } from './lux-helpers.js';

export async function tiktokStalkLocal(username) {
  const { data } = await axios.get(`https://www.tiktok.com/@${username}`, {
    headers: { 'User-Agent': UA },
    timeout: 20000
  });

  const script = cheerio.load(data)('#__UNIVERSAL_DATA_FOR_REHYDRATION__').html();
  if (!script) throw new Error('tiktok_sin_datos');

  const info = JSON.parse(script)?.__DEFAULT_SCOPE__?.['webapp.user-detail']?.userInfo;
  if (!info?.user) throw new Error('tiktok_sin_usuario');

  const { user, stats } = info;
  return {
    id: user.id || null,
    username: user.uniqueId || username,
    name: user.nickname || null,
    avatar: user.avatarLarger || null,
    bio: user.signature || null,
    verified: Boolean(user.verified),
    followers: abbr(stats?.followerCount),
    following: abbr(stats?.followingCount),
    likes: abbr(stats?.heart),
    videos: abbr(stats?.videoCount),
    friends: abbr(stats?.friendCount),
    url: `https://www.tiktok.com/@${username}`
  };
}

export async function imageSearchLocal(query, limit = 10) {
  let urls = [];

  try {
    const { data } = await axios.get(`https://www.google.com/search?q=${encodeURIComponent(query)}&tbm=isch`, {
      headers: { 'user-agent': UA },
      timeout: 15000
    });
    urls = [...data.matchAll(/"ou":"(.*?)"/g)].map((match) => match[1]);
  } catch {
    urls = [];
  }

  if (!urls.length) {
    const { data } = await axios.get(`https://www.bing.com/images/search?q=${encodeURIComponent(query)}`, {
      headers: { 'user-agent': UA },
      timeout: 15000
    });
    const $ = cheerio.load(data);
    $('a.iusc').each((_, element) => {
      try {
        const parsed = JSON.parse($(element).attr('m') || '{}');
        if (parsed.murl) urls.push(parsed.murl);
      } catch {}
    });
  }

  return [...new Set(urls)]
    .filter((url) => /\.(jpe?g|png|webp)$/i.test(url))
    .slice(0, limit)
    .map((image) => ({ image, video: null, title: '' }));
}

export async function wallpaperSearchLocal(query) {
  const results = await imageSearchLocal(`${query} wallpaper 4k fondo de pantalla`, 12);
  return results.map((item) => ({ image: item.image, title: query }));
}

export async function lyricsSearchLocal(query) {
  const { data } = await axios.get(`https://genius.com/api/search/multi?per_page=5&q=${encodeURIComponent(query)}`, {
    headers: { accept: 'application/json', 'user-agent': UA },
    timeout: 20000
  });

  const hit = data?.response?.sections
    .flatMap((section) => section.hits || [])
    .map((entry) => entry?.result)
    .find((result) => result?.url && result?.title);
  if (!hit) throw new Error('genius_sin_letra');

  const html = await axios.get(hit.url, { headers: { 'user-agent': UA }, timeout: 20000 }).then((res) => res.data);
  const $ = cheerio.load(html);
  let lyrics = '';
  $('#lyrics-root div[data-lyrics-container="true"]').each((_, element) => {
    lyrics += cheerio.load(String($(element).html() || '').replace(/<br\s*\/?>/gi, '\n')).text().trim();
  });

  if (!lyrics.trim()) throw new Error('genius_sin_letra');
  return { title: hit.title, artist: hit.artist_names || '', lyrics: lyrics.trim(), image: hit.header_image_url || null };
}

export async function tiktokDownloadViaTikwm(url) {
  const data = await tiktokDownloadLocal(url);
  const download = data.download || {};
  const videoUrl = firstUrl(download.hd, download.hdApi, download.sd);
  const images = asArray(data.images).filter(isUrl);
  const music = firstUrl(data.music, data.musicPlay);
  if (!videoUrl && !images.length) throw new Error('tikwm no encontró media en ese TikTok');
  return { title: data.title || 'TikTok Media', images, music, videoUrl };
}
