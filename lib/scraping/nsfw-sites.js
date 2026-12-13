import axios from 'axios';
import * as cheerio from 'cheerio';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const HEADERS = { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8' };

const pedir = async (url) => {
  const { data, status } = await axios.get(url, { headers: HEADERS, timeout: 20000, validateStatus: () => true });
  if (status >= 400) throw new Error(`HTTP ${status}`);
  return String(data || '');
};

const absoluta = (base, href) => {
  try { return new URL(href, base).href; } catch { return null; }
};

const emparejar = (html, regex) => html.match(regex)?.[1] || null;

export async function phSearch(query, limit = 10) {
  const html = await pedir(`https://www.pornhub.com/video/search?search=${encodeURIComponent(query)}`);
  const $ = cheerio.load(html);
  const items = [];
  $('li.pcVideoListItem, div.videoBox').each((_, el) => {
    if (items.length >= limit) return false;
    const a = $(el).find('a').first();
    const url = absoluta('https://www.pornhub.com', a.attr('href'));
    const title = $(el).find('.title a, .videoTitle').text().trim() || a.attr('title') || '';
    if (!url || !title) return;
    items.push({
      title,
      url,
      duration: $(el).find('.duration, var.duration').text().trim() || '-',
      views: $(el).find('.views, var.views').text().trim() || '',
      thumb: $(el).find('img').attr('data-thumb') || $(el).find('img').attr('src') || ''
    });
  });
  if (!items.length) throw new Error('Sin resultados');
  return items;
}

export async function phDownload(url) {
  const html = await pedir(url);
  const defs = emparejar(html, /var\s+flashvars_\d+\s*=\s*(\{[\s\S]*?\});\s*\n/);
  let fuentes = [];
  if (defs) {
    try {
      const parsed = JSON.parse(defs);
      fuentes = (parsed.mediaDefinitions || []).filter((m) => m.videoUrl).map((m) => ({ url: m.videoUrl, quality: m.quality || m.format || 'video' }));
    } catch {}
  }
  if (!fuentes.length) {
    const altas = emparejar(html, /"videoUrl":"(https:[^"]+)"/g);
    if (altas) fuentes.push({ url: altas.replace(/\\\//g, '/'), quality: 'HD' });
  }
  if (!fuentes.length) throw new Error('No se encontraron fuentes de video');
  return { title: emparejar(html, /<title>([^<]+)<\/title>/)?.[0]?.replace(/<[^>]+>/g, '').trim() || 'Video', thumb: emparejar(html, /"image":"(https:[^"]+)"/)?.replace(/\\\//g, '/') || null, sources: fuentes };
}

export async function xnxxSearch(query, limit = 10) {
  const html = await pedir(`https://www.xnxx.com/search/${encodeURIComponent(query)}`);
  const $ = cheerio.load(html);
  const items = [];
  $('div.mozaique div.thumb, div.mozaique div.thumb-block').each((_, el) => {
    if (items.length >= limit) return false;
    const a = $(el).find('a').first();
    const url = absoluta('https://www.xnxx.com', a.attr('href'));
    const title = $(el).find('.title a, p a').text().trim() || '';
    if (!url || !title) return;
    items.push({ title, url, duration: $(el).find('.metadata .duration, span.duration').text().trim() || '-', thumb: $(el).find('img').attr('data-src') || $(el).find('img').attr('src') || '' });
  });
  if (!items.length) throw new Error('Sin resultados');
  return items;
}

export async function xnxxDownload(url) {
  const html = await pedir(url);
  const high = emparejar(html, /html5player\.setVideoUrlHigh\('([^']+)'\)/);
  const low = emparejar(html, /html5player\.setVideoUrlLow\('([^']+)'\)/);
  const sources = [];
  if (high) sources.push({ url: high.replace(/\\\//g, '/'), quality: 'HD' });
  if (low) sources.push({ url: low.replace(/\\\//g, '/'), quality: 'SD' });
  if (!sources.length) throw new Error('No se encontraron fuentes de video');
  return { title: emparejar(html, /<title>([^<]+)<\/title>/)?.[0]?.replace(/<[^>]+>/g, '').trim() || 'Video', thumb: emparejar(html, /"thumbnailUrl":"([^"]+)"/)?.replace(/\\\//g, '/') || null, sources };
}

export async function xvideosSearch(query, limit = 10) {
  const html = await pedir(`https://www.xvideos.com/?k=${encodeURIComponent(query)}`);
  const $ = cheerio.load(html);
  const items = [];
  $('div.mozaique div.thumb-block').each((_, el) => {
    if (items.length >= limit) return false;
    const a = $(el).find('a').first();
    const url = absoluta('https://www.xvideos.com', a.attr('href'));
    const title = $(el).find('p a, .title').text().trim() || '';
    if (!url || !title) return;
    items.push({ title, url, duration: $(el).find('span.duration').text().trim() || '-', thumb: $(el).find('img').attr('data-src') || $(el).find('img').attr('src') || '' });
  });
  if (!items.length) throw new Error('Sin resultados');
  return items;
}

export async function xvideosDownload(url) {
  const html = await pedir(url);
  const high = emparejar(html, /html5player\.setVideoUrlHigh\('([^']+)'\)/);
  const low = emparejar(html, /html5player\.setVideoUrlLow\('([^']+)'\)/);
  const sources = [];
  if (high) sources.push({ url: high.replace(/\\\//g, '/'), quality: 'HD' });
  if (low) sources.push({ url: low.replace(/\\\//g, '/'), quality: 'SD' });
  if (!sources.length) throw new Error('No se encontraron fuentes de video');
  return { title: emparejar(html, /<title>([^<]+)<\/title>/)?.[0]?.replace(/<[^>]+>/g, '').trim() || 'Video', thumb: emparejar(html, /"thumbnailUrl":"([^"]+)"/)?.replace(/\\\//g, '/') || null, sources };
}

export async function xhamsterSearch(query, limit = 10) {
  const html = await pedir(`https://xhamster.com/search/${encodeURIComponent(query)}`);
  const $ = cheerio.load(html);
  const items = [];
  $('div.thumb-list__item, .video-thumb').each((_, el) => {
    if (items.length >= limit) return false;
    const a = $(el).find('a.video-thumb__image-container, a').first();
    const url = absoluta('https://xhamster.com', a.attr('href'));
    const title = $(el).find('.video-thumb-info__name, .thumb-image-container__title').text().trim() || a.attr('title') || '';
    if (!url || !title) return;
    items.push({ title, url, duration: $(el).find('.thumb-image-container__duration, .duration').text().trim() || '-', thumb: $(el).find('img').attr('src') || '' });
  });
  if (!items.length) throw new Error('Sin resultados');
  return items;
}

export async function xhamsterDownload(url) {
  const html = await pedir(url);
  const links = [...new Set([...html.matchAll(/https:\/\/[^"'\s]+\.mp4[^"'\s]*/g)].map((m) => m[0].replace(/\\\//g, '/')))];
  if (!links.length) throw new Error('No se encontraron fuentes de video');
  const fuentes = links.slice(0, 4).map((link, i) => ({ url: link, quality: i === 0 ? 'HD' : `opción ${i + 1}` }));
  return { title: emparejar(html, /"videoTitle":"([^"]+)"/) || 'Video', thumb: emparejar(html, /"image":"([^"]+)"/)?.replace(/\\\//g, '/') || null, sources: fuentes };
}

export async function nhSearch(query, limit = 5) {
  const { data } = await axios.get('https://nhentai.net/api/v2/search', {
    params: { query, page: 1 },
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    timeout: 20000
  });
  return (data?.result || []).slice(0, limit).map((g) => ({
    id: g.id,
    title: g.english_title || g.japanese_title || g.title?.english || g.title?.pretty || `Doujin ${g.id}`,
    pages: g.num_pages,
    tags: (g.tags || []).map((t) => t.name).slice(0, 6),
    thumb: g.thumbnail
  }));
}

export async function nhGallery(id) {
  const { data } = await axios.get(`https://nhentai.net/api/gallery/${encodeURIComponent(id)}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    timeout: 20000
  });
  const base = `https://i.nhentai.net/galleries/${data.media_id}`;
  const images = (data.images?.pages || []).map((p, i) => `${base}/${i + 1}.${p.t === 'j' ? 'jpg' : 'png'}`);
  return {
    id: data.id,
    title: data.title?.english || data.title?.pretty || `Doujin ${data.id}`,
    pages: data.num_pages,
    tags: (data.tags || []).map((t) => t.name).slice(0, 10),
    images
  };
}

export async function rule34Random(tag) {
  const tags = ['rating:explicit', tag].filter(Boolean).join('+');
  const { data } = await axios.get('https://api.rule34.xxx/index.php', {
    params: { page: 'dapi', s: 'post', q: 'index', json: 1, limit: 100, tags },
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    timeout: 20000
  });
  const posts = Array.isArray(data) ? data : [];
  if (!posts.length) throw new Error('sin_media');
  return posts[Math.floor(Math.random() * posts.length)];
}
