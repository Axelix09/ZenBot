import axios from 'axios';
import * as cheerio from 'cheerio';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';
const abbr = (value) => {
  const number = parseInt(String(value ?? '').replace(/\D/g, ''), 10) || 0;
  return number >= 1e9 ? `${(number / 1e9).toFixed(1).replace('.0', '')}B`
    : number >= 1e6 ? `${(number / 1e6).toFixed(1).replace('.0', '')}M`
      : number >= 1e3 ? `${(number / 1e3).toFixed(1).replace('.0', '')}K`
        : String(number);
};

export async function tiktokDownload(url) {
  const { data } = await axios.get(`https://tikwm.com/api/?url=${encodeURIComponent(url)}`, { timeout: 25000 });
  const result = data?.data;
  if (!result) throw new Error('tikwm_sin_datos');

  const images = Array.isArray(result.images) ? result.images.filter(Boolean) : [];
  const videoUrl = images.length ? null : result.play || result.hdplay || null;
  if (!videoUrl && !images.length) throw new Error('tikwm_sin_media');

  return {
    title: result.title || 'TikTok Media',
    images,
    music: result.music_info?.play || result.music || null,
    videoUrl
  };
}

export async function tiktokSearch(query) {
  const { data } = await axios.get('https://www.tikwm.com/api/feed/search', {
    params: { keywords: query, count: 12, cursor: 0, web: 1, hd: 1 },
    headers: { 'User-Agent': UA, Referer: 'https://www.tikwm.com/' },
    timeout: 20000
  });

  const videos = data?.data?.videos || [];
  return videos.slice(0, 5).map((video) => ({
    url: `https://www.tiktok.com/@${video.author?.unique_id}/video/${video.video_id}`,
    title: video.title || 'Sin descripción',
    author: video.author?.nickname || 'TikTok User',
    duration: video.duration || 0,
    plays: video.play_count || 0,
    images: Array.isArray(video.images) ? video.images : []
  })).filter((item) => item.url);
}

export async function tiktokStalk(username) {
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

export async function imageSearch(query, limit = 10) {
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
    cheerio.load(data)('a.iusc').each((_, element) => {
      try {
        const parsed = JSON.parse(cheerio.load(data)(element).attr('m') || '{}');
        if (parsed.murl) urls.push(parsed.murl);
      } catch {}
    });
  }

  return [...new Set(urls)]
    .filter((url) => /\.(jpe?g|png|webp)$/i.test(url))
    .slice(0, limit)
    .map((image) => ({ image, video: null, title: '' }));
}

export async function wallpaperSearch(query) {
  const results = await imageSearch(`${query} wallpaper 4k fondo de pantalla`, 12);
  return results.map((item) => ({ image: item.image, title: query }));
}

export async function lyricsSearch(query) {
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

export async function youtubeMedia(url, type = 'video') {
  const { data } = await axios.get(`https://backend1.tioo.eu.org/youtube?url=${encodeURIComponent(url)}`, { timeout: 30000 });
  if (!data?.status) throw new Error('tioo_sin_datos');

  const media = type === 'audio' ? data.mp3 : data.mp4;
  if (!media) throw new Error('tioo_sin_enlace');
  return { url: media, title: data.title || 'YouTube Media', extension: type === 'audio' ? 'mp3' : 'mp4' };
}
