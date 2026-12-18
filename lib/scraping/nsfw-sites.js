import axios from 'axios';
import * as cheerio from 'cheerio';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const HEADERS = { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8' };

const pedir = async (url) => {
  const { data, status } = await axios.get(url, { headers: HEADERS, timeout: 20000, validateStatus: () => true });
  if (status >= 400) throw new Error(`HTTP ${status}`);
  return String(data || '');
};

const extraerMediaDefinitions = (html) => {
  const start = html.indexOf('mediaDefinitions');
  if (start === -1) return null;
  const arrStart = html.indexOf('[', start);
  if (arrStart === -1) return null;
  let depth = 0;
  let end = -1;
  for (let i = arrStart; i < html.length; i++) {
    if (html[i] === '[') depth++;
    else if (html[i] === ']') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  if (end === -1) return null;
  try {
    return JSON.parse(html.slice(arrStart, end + 1).replace(/\\\//g, '/'));
  } catch {
    return null;
  }
};

const absoluta = (base, href) => {
  try { return new URL(href, base).href; } catch { return null; }
};

const emparejar = (html, regex) => html.match(regex)?.[1] || null;

export async function phSearch(query, limit = 10) {
  const html = await pedir(`https://www.pornhub.com/video/search?search=${encodeURIComponent(query)}`);
  const $ = cheerio.load(html);
  const items = [];
  const agregar = (el) => {
    if (items.length >= limit) return false;
    const a = $(el).find('a').first();
    const url = absoluta('https://www.pornhub.com', a.attr('href'));
    const title = $(el).find('.title a, .videoTitle').text().trim() || a.attr('title') || $(el).find('img').attr('alt') || '';
    if (!url || !title) return;
    items.push({
      title,
      url,
      duration: $(el).find('.duration, var.duration').text().trim() || '-',
      views: $(el).find('.views, var.views').text().trim() || '',
      thumb: $(el).find('img').attr('data-thumb') || $(el).find('img').attr('src') || ''
    });
  };
  $('li.pcVideoListItem').each((_, el) => agregar(el));
  if (items.length < limit) $('li[data-video-vkey]').each((_, el) => agregar(el));
  if (items.length < limit) $('div.videoBox').each((_, el) => agregar(el));
  if (!items.length) throw new Error('Sin resultados');
  return items;
}

export async function phDownload(url) {
  const html = await pedir(url);
  const defs = extraerMediaDefinitions(html);
  let fuentes = [];
  if (Array.isArray(defs)) {
    fuentes = defs.filter((m) => m.videoUrl).map((m) => ({ url: m.videoUrl, quality: m.quality || m.format || 'video' }));
  }
  if (!fuentes.length) {
    const alta = emparejar(html, /"videoUrl":"(https:[^"]+)"/);
    if (alta) fuentes.push({ url: alta.replace(/\\\//g, '/'), quality: 'HD' });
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
  const titulo = emparejar(html, /html5player\.setTitle\('([^']+)'\)/)
    || emparejar(html, /<meta property="og:title" content="([^"]+)"/)
    || emparejar(html, /<title>([^<]+)<\/title>/)?.[0]?.replace(/<[^>]+>/g, '').trim();
  return { title: titulo || 'Video', thumb: emparejar(html, /"thumbnailUrl":"([^"]+)"/)?.replace(/\\\//g, '/') || null, sources };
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
  const links = [...new Set([...html.matchAll(/https:\/\/[^"'\s\\]+\.mp4[^"'\s\\]*/g)].map((m) => m[0].replace(/\\\//g, '/')))];
  if (!links.length) throw new Error('No se encontraron fuentes de video');
  const master = links.find((link) => link.includes('.m3u8'));
  if (master) {
    try {
      const { data: m3u8 } = await axios.get(master, { headers: { 'User-Agent': UA, Referer: 'https://xhamster.com/' }, timeout: 15000 });
      const sources = [];
      const lineas = String(m3u8).split('\n');
      for (let i = 0; i < lineas.length; i++) {
        if (!lineas[i].startsWith('#EXT-X-STREAM-INF')) continue;
        const res = lineas[i].match(/RESOLUTION=(\d+)x(\d+)/);
        const target = lineas[i + 1]?.trim();
        if (!res || !target) continue;
        const streamUrl = target.startsWith('http') ? target : new URL(target, master).href;
        sources.push({ url: streamUrl, quality: `HLS ${res[2]}p` });
      }
      sources.sort((a, b) => parseInt(b.quality) - parseInt(a.quality));
      if (sources.length) {
        return { title: emparejar(html, /"videoTitle":"([^"]+)"/) || 'Video', thumb: emparejar(html, /"image":"([^"]+)"/)?.replace(/\\\//g, '/') || null, sources };
      }
    } catch {}
  }
  const fuentes = links.slice(0, 4).map((link, i) => ({ url: link, quality: link.includes('.m3u8') ? `HLS opción ${i + 1}` : i === 0 ? 'HD' : `opción ${i + 1}` }));
  return { title: emparejar(html, /"videoTitle":"([^"]+)"/) || 'Video', thumb: emparejar(html, /"image":"([^"]+)"/)?.replace(/\\\//g, '/') || null, sources: fuentes };
}

const MIRROR_NH = 'https://nhentai.xxx';
const UA_MIRROR = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const pedirMirror = async (url) => {
  const { data, status } = await axios.get(url, { headers: { 'User-Agent': UA_MIRROR, Referer: `${MIRROR_NH}/` }, timeout: 15000, validateStatus: () => true });
  if (status >= 400) throw new Error(`HTTP ${status}`);
  return String(data || '');
};

const nhMirrorSearch = async (query, limit) => {
  const html = await pedirMirror(`${MIRROR_NH}/search/?q=${encodeURIComponent(query)}`);
  const $ = cheerio.load(html);
  const items = [];
  const vistas = new Set();
  $('a[href^="/g/"]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href || vistas.has(href) || !/^\/g\/\d+\//.test(href)) return;
    vistas.add(href);
    if (items.length >= limit) return false;
    const img = $(el).find('img');
    const title = $(el).find('.caption, .title, span').first().text().trim() || img.attr('alt') || img.attr('title') || '';
    const id = href.match(/\/g\/(\d+)\//)?.[1];
    if (!id || !title) return;
    items.push({ id, title, thumb: img.attr('src') || '' });
  });
  if (!items.length) throw new Error('Sin resultados');
  return items;
};

const nhMirrorGallery = async (id) => {
  const url = `${MIRROR_NH}/g/${encodeURIComponent(id)}/`;
  const html = await pedirMirror(url);
  const $ = cheerio.load(html);
  const title = $('h1, h2').first().text().trim() || $('meta[property="og:title"]').attr('content') || `Doujin ${id}`;
  const server = $('#load_server').val() || '5';
  const imgDir = $('#load_dir').val() || '';
  const galleryId = $('#load_id').val() || id;
  const totalPaginas = parseInt($('#load_pages').val()) || 0;
  if (!imgDir || !totalPaginas) throw new Error('No se pudo cargar la galería solicitada.');

  const imagenes = new Array(totalPaginas);
  let cursor = 0;
  const trabajadoras = Array.from({ length: Math.min(5, totalPaginas) }, async () => {
    while (cursor < totalPaginas) {
      const n = ++cursor;
      try {
        const pagina = await pedirMirror(`${MIRROR_NH}/g/${encodeURIComponent(id)}/${n}/`);
        const $$ = cheerio.load(pagina);
        const src = $$('#fimg').attr('data-src') || $$('#fimg').attr('src') || '';
        if (src) imagenes[n - 1] = src.startsWith('http') ? src : `https:${src}`;
      } catch {}
    }
  });
  await Promise.all(trabajadoras);

  for (let n = 1; n <= totalPaginas; n++) {
    imagenes[n - 1] ||= `https://i${server}.nhentaimg.com/${imgDir}/${galleryId}/${n}.jpg`;
  }
  const final = imagenes.filter(Boolean);
  if (!final.length) throw new Error('No se pudo cargar la galería solicitada.');
  const tags = [];
  $('li.tags a.tag_btn .tag_name').each((_, el) => {
    const name = $(el).text().trim();
    if (name && name.toLowerCase() !== 'pages' && tags.length < 10) tags.push(name);
  });
  return { id, title, pages: final.length, tags, images: final };
};

export async function nhSearch(query, limit = 5) {
  try {
    const { data } = await axios.get('https://nhentai.net/api/v2/search', {
      params: { query, page: 1 },
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      timeout: 20000
    });
    const resultados = (data?.result || []).slice(0, limit).map((g) => ({
      id: g.id,
      title: g.english_title || g.japanese_title || g.title?.english || g.title?.pretty || `Doujin ${g.id}`,
      pages: g.num_pages,
      tags: (g.tags || []).map((t) => t.name).slice(0, 6),
      thumb: g.thumbnail
    }));
    if (resultados.length) return resultados;
  } catch {}
  return nhMirrorSearch(query, limit);
}

export async function nhGallery(id) {
  try {
    const { data } = await axios.get(`https://nhentai.net/api/v2/gallery/${encodeURIComponent(id)}`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      timeout: 20000
    });
    const base = `https://i.nhentai.net/galleries/${data.media_id}`;
    const images = (data.images?.pages || []).map((p, i) => `${base}/${i + 1}.${p.t === 'j' ? 'jpg' : 'png'}`);
    if (images.length) {
      return {
        id: data.id,
        title: data.title?.english || data.title?.pretty || `Doujin ${data.id}`,
        pages: data.num_pages,
        tags: (data.tags || []).map((t) => t.name).slice(0, 10),
        images
      };
    }
  } catch {}
  try {
    const { data } = await axios.get(`https://nhentai.net/api/gallery/${encodeURIComponent(id)}`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      timeout: 20000
    });
    const base = `https://i.nhentai.net/galleries/${data.media_id}`;
    const images = (data.images?.pages || []).map((p, i) => `${base}/${i + 1}.${p.t === 'j' ? 'jpg' : 'png'}`);
    if (images.length) {
      return {
        id: data.id,
        title: data.title?.english || data.title?.pretty || `Doujin ${data.id}`,
        pages: data.num_pages,
        tags: (data.tags || []).map((t) => t.name).slice(0, 10),
        images
      };
    }
  } catch {}
  return nhMirrorGallery(id);
}

export async function rule34Random(tag) {
  const tags = ['rating:explicit', tag].filter(Boolean).join('+');
  try {
    const { data } = await axios.get('https://api.rule34.xxx/index.php', {
      params: { page: 'dapi', s: 'post', q: 'index', json: 1, limit: 100, tags },
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      timeout: 20000
    });
    const posts = Array.isArray(data) ? data : [];
    if (posts.length) return posts[Math.floor(Math.random() * posts.length)];
  } catch {}
  const UA_MOVIL = 'Mozilla/5.0 (Linux; Android 11; Redmi Note 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
  const variantesTags = tag ? [tag, ''] : [''];
  for (let intento = 0; intento < 3; intento++) {
    try {
      const pid = Math.floor(Math.random() * 5);
      const tagsPaheal = variantesTags[intento % variantesTags.length] || undefined;
      const { data } = await axios.get('https://rule34.paheal.net/api/danbooru/find_posts', {
        params: { limit: 20, pid, ...(tagsPaheal ? { tags: tagsPaheal } : {}) },
        headers: { 'User-Agent': UA_MOVIL },
        timeout: 12000
      });
      const $ = cheerio.load(String(data), { xmlMode: true });
      const items = [];
      $('post').each((_, el) => {
        const fileUrl = $(el).attr('file_url');
        if (!fileUrl) return;
        items.push({
          id: $(el).attr('id'),
          file_url: fileUrl,
          url: fileUrl,
          full: fileUrl,
          preview: $(el).attr('preview_url') || '',
          tags: $(el).attr('tags') || ''
        });
      });
      if (items.length) return items[Math.floor(Math.random() * items.length)];
    } catch {}
  }
  throw new Error('sin_media');
}
