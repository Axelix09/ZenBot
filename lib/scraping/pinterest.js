/*
 * © Created by AxelDev09 🔥
 * GitHub: https://github.com/AxelDev09
 * Instagram: @axeldev09
 * Deja los créditos we 🗣️
 */

import axios from 'axios';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const execFileAsync = promisify(execFile);

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const IMG_HEADERS = {
  'User-Agent': UA,
  Referer: 'https://www.pinterest.com/',
  Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8'
};

const ERROR_PIN_INDIVIDUAL = 'Pinterest ya no muestra pins individuales sin sesión iniciada. Probá con una búsqueda, ej: gatos';

let _sesion = null;

async function obtenerSesion() {
  if (_sesion && Date.now() - _sesion.t < 8 * 60 * 1000) return _sesion;
  const res = await axios.get('https://www.pinterest.com/', {
    headers: {
      'User-Agent': UA,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8'
    },
    timeout: 10000
  });
  const cookies = (res.headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; ');
  const csrf = (cookies.match(/csrftoken=([^;]+)/) || [])[1] || '';
  if (!cookies || !csrf) throw new Error('No se pudo iniciar la sesión anónima de Pinterest.');
  _sesion = { cookies, csrf, t: Date.now() };
  return _sesion;
}

const esEnlacePin = (input) => input.includes('pinterest.com/pin/') || input.includes('pin.it/');

async function pedirBusqueda(query, pageSize, scope = 'pins') {
  const { cookies, csrf } = await obtenerSesion();
  const sourceUrl = `/search/pins/?q=${encodeURIComponent(query)}`;
  const data = JSON.stringify({
    options: { query, scope, page_size: pageSize, bookmarks: [], no_fetch_context_on_feed: false },
    context: {}
  });
  return axios.get('https://www.pinterest.com/resource/BaseSearchResource/get/', {
    params: { source_url: sourceUrl, data },
    headers: {
      'User-Agent': UA,
      Accept: 'application/json, text/javascript, */*, q=0.01',
      'X-Requested-With': 'XMLHttpRequest',
      'X-CSRFToken': csrf,
      'X-App-Version': '3fb2f5a',
      'X-Pinterest-Source-Url': sourceUrl,
      'X-Pinterest-PWS-Handler': 'www/search/[scope].js',
      Referer: 'https://www.pinterest.com' + sourceUrl,
      Cookie: cookies
    },
    timeout: 12000,
    validateStatus: () => true
  });
}

async function buscarPines(query, pageSize, scope = 'pins') {
  let res = await pedirBusqueda(query, pageSize, scope);
  let results = res.data?.resource_response?.data?.results;
  if (!Array.isArray(results) || !results.length) {
    _sesion = null;
    res = await pedirBusqueda(query, pageSize, scope);
    results = res.data?.resource_response?.data?.results;
  }
  if (!Array.isArray(results) || !results.length) throw new Error('Sin resultados en Pinterest.');
  return results;
}

function extraerAutor(pin) {
  const p = pin.pinner || {};
  return {
    id: p.id || null,
    username: p.username || null,
    nombre: p.full_name || null,
    avatar: p.image_large_url || p.image_medium_url || null,
    seguidores: p.follower_count ?? null,
    verificado: !!p.is_verified_merchant
  };
}

function extraerBoard(pin) {
  const b = pin.board || {};
  return {
    id: b.id || null,
    nombre: b.name || null,
    pines: b.pin_count ?? null,
    thumb: b.images?.['236x']?.[0]?.url || null
  };
}

function extraerTags(pin) {
  return pin.pin_join?.visual_annotation || [];
}

function extraerStats(pin) {
  const r = pin.reaction_counts || {};
  return {
    reacciones: r['1'] ?? 0,
    comentarios: r['2'] ?? 0
  };
}

function extraerImagenes(pin) {
  const imgs = pin.images || {};
  const formatos = ['orig', '736x', '564x', '474x', '236x', '170x'];
  const resultado = {};
  for (const f of formatos) {
    const img = imgs[f];
    const obj = Array.isArray(img) ? img[0] : img;
    if (obj?.url) {
      resultado[f] = {
        url: obj.url,
        width: obj.width || null,
        height: obj.height || null
      };
    }
  }
  return resultado;
}

function extraerMetadatosBase(pin) {
  const storyTitle = pin.story_pin_data?.metadata?.pin_title || '';
  return {
    id: pin.id,
    pinUrl: `https://www.pinterest.com/pin/${pin.id}/`,
    title: pin.title || pin.grid_title || storyTitle || '',
    description: pin.description || '',
    link: pin.link || null,
    dominio: pin.domain || null,
    seoAltText: pin.seo_alt_text || pin.auto_alt_text || null,
    colorDominante: pin.dominant_color || null,
    creado: pin.created_at || null,
    autor: extraerAutor(pin),
    board: extraerBoard(pin),
    tags: extraerTags(pin),
    stats: extraerStats(pin),
    esPromocionado: !!pin.is_promoted
  };
}

function extraerVideoNormal(pin) {
  const list = pin.videos?.video_list;
  if (!list) return null;
  const variantes = [];
  for (const [nombre, v] of Object.entries(list)) {
    if (!v?.url) continue;
    variantes.push({
      calidad: nombre,
      url: v.url,
      tipo: v.url.endsWith('.m3u8') ? 'hls' : 'mp4',
      width: v.width || null,
      height: v.height || null,
      duration: v.duration || null,
      thumbnail: v.thumbnail || null
    });
  }
  if (!variantes.length) return null;
  variantes.sort((a, b) => (b.height || 0) - (a.height || 0));
  const mejor = variantes[0];
  return {
    ...extraerMetadatosBase(pin),
    tipo: 'video',
    esStoryPin: false,
    url: mejor.url,
    streamType: mejor.tipo,
    width: mejor.width,
    height: mejor.height,
    durationMs: mejor.duration,
    durationSec: mejor.duration ? Math.round(mejor.duration / 1000) : null,
    thumbnail: mejor.thumbnail || pin.images?.orig?.url || pin.images?.['736x']?.url || null,
    variantes
  };
}

function extraerVideoDeStory(pin) {
  const story = pin.story_pin_data;
  if (!story?.pages) return null;
  const videos = [];
  for (const page of story.pages) {
    for (const block of page.blocks || []) {
      if (block.block_type !== 3 && !block.video) continue;
      const list = block.video?.video_list;
      if (!list) continue;
      for (const [nombre, v] of Object.entries(list)) {
        if (!v?.url) continue;
        videos.push({
          calidad: nombre,
          url: v.url,
          tipo: v.url.endsWith('.m3u8') ? 'hls' : 'mp4',
          width: v.width || null,
          height: v.height || null,
          duration: v.duration || null,
          thumbnail: v.thumbnail || null
        });
      }
    }
  }
  if (!videos.length) return null;
  videos.sort((a, b) => (b.height || 0) - (a.height || 0));
  const mejor = videos[0];
  const totalDur = story.total_video_duration || mejor.duration;
  return {
    ...extraerMetadatosBase(pin),
    tipo: 'video',
    esStoryPin: true,
    url: mejor.url,
    streamType: mejor.tipo,
    width: mejor.width,
    height: mejor.height,
    durationMs: totalDur,
    durationSec: totalDur ? Math.round(totalDur / 1000) : null,
    thumbnail: mejor.thumbnail || pin.images?.orig?.url || null,
    variantes: videos
  };
}

function extraerImagenDeStory(pin) {
  const pages = pin.story_pin_data?.pages;
  if (!pages) return null;
  const imagenes = [];
  for (const page of pages) {
    for (const block of page.blocks || []) {
      if (block.type !== 'story_pin_image_block') continue;
      const firma = block.image_signature;
      if (!firma) continue;
      imagenes.push({
        firma,
        url: pin.images?.orig?.url || pin.images?.['736x']?.url || null
      });
    }
  }
  if (!imagenes.length) return null;
  return {
    ...extraerMetadatosBase(pin),
    tipo: 'imagen',
    esStoryPin: true,
    imagenes,
    url: imagenes[0].url,
    thumbnail: imagenes[0].url,
    formatos: extraerImagenes(pin)
  };
}

function extraerImagenNormal(pin) {
  const formatos = extraerImagenes(pin);
  if (!Object.keys(formatos).length) return null;
  const mejor = formatos.orig || formatos['736x'] || formatos['564x'] || formatos['236x'];
  return {
    ...extraerMetadatosBase(pin),
    tipo: 'imagen',
    esStoryPin: false,
    url: mejor?.url || null,
    thumbnail: formatos['236x']?.url || mejor?.url || null,
    width: mejor?.width || null,
    height: mejor?.height || null,
    formatos
  };
}

export async function pinsearch(query, limit = 50) {
  if (!query || typeof query !== 'string' || !query.trim()) throw new Error('Debes indicar una búsqueda.');
  const count = Math.min(Math.max(Number(limit) || 50, 1), 50);
  const results = await buscarPines(query.trim(), Math.max(count, 25));
  const items = [];
  const seen = new Set();

  for (const pin of results) {
    if (items.length >= count) break;
    if (!pin?.id || seen.has(pin.id)) continue;
    const item = extraerImagenNormal(pin);
    if (!item?.url) continue;
    seen.add(pin.id);
    items.push(item);
  }

  if (!items.length) throw new Error('Sin resultados en Pinterest.');
  return items;
}

export async function pinvid(input, limit = 5) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('Debes indicar una búsqueda de videos.');
  if (esEnlacePin(input)) throw new Error(ERROR_PIN_INDIVIDUAL);

  const n = Math.max(1, Math.min(Number(limit) || 5, 20));
  const items = [];
  const seen = new Set();

  try {
    const results = await buscarPines(input.trim(), 50, 'videos');
    for (const pin of results) {
      if (items.length >= n) break;
      if (!pin?.id || seen.has(pin.id)) continue;
      const item = extraerVideoNormal(pin);
      if (item) {
        seen.add(pin.id);
        items.push(item);
      }
    }
  } catch {}

  if (items.length < n) {
    try {
      const results = await buscarPines(input.trim(), 50, 'pins');
      for (const pin of results) {
        if (items.length >= n) break;
        if (!pin?.id || seen.has(pin.id)) continue;
        const item = extraerVideoDeStory(pin);
        if (item) {
          seen.add(pin.id);
          items.push(item);
        }
      }
    } catch {}
  }

  if (!items.length) throw new Error('No se encontraron videos en Pinterest.');
  return items;
}

export async function pinimg(input, limit = 20) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('Debes indicar un pin o una búsqueda.');
  if (esEnlacePin(input)) throw new Error(ERROR_PIN_INDIVIDUAL);

  const n = Math.max(1, Math.min(Number(limit) || 20, 50));
  const results = await buscarPines(input.trim(), Math.max(n, 25), 'pins');
  const items = [];
  const seen = new Set();

  for (const pin of results) {
    if (items.length >= n) break;
    if (!pin?.id || seen.has(pin.id)) continue;

    let item = null;
    if (pin.story_pin_data?.pages) {
      item = extraerImagenDeStory(pin);
    } else {
      item = extraerImagenNormal(pin);
    }

    if (!item?.url) continue;
    seen.add(pin.id);
    items.push(item);
  }

  if (!items.length) throw new Error('Sin resultados en Pinterest.');
  return items;
}

export async function pinFetchBuffer(url) {
  const { data } = await axios.get(url, {
    headers: IMG_HEADERS,
    responseType: 'arraybuffer',
    timeout: 10000
  });
  return Buffer.from(data);
}

export async function convertHlsToMp4(hlsUrl) {
  if (!hlsUrl || !hlsUrl.includes('.m3u8')) {
    throw new Error('La URL no es un HLS válido (.m3u8)');
  }
  const tmpFile = join(tmpdir(), `pinterest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.mp4`);
  try {
    await execFileAsync('ffmpeg', [
      '-v', 'quiet',
      '-user_agent', UA,
      '-headers', 'Referer: https://www.pinterest.com/\r\n',
      '-i', hlsUrl,
      '-c', 'copy',
      '-bsf:a', 'aac_adtstoasc',
      '-y', tmpFile
    ], { timeout: 25000 });
    return await readFile(tmpFile);
  } finally {
    await unlink(tmpFile).catch(() => {});
  }
}
