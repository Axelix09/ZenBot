import axios from 'axios';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const IMG_HEADERS = {
  'User-Agent': UA,
  Referer: 'https://www.pinterest.com/',
  Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8'
};

const ERROR_PIN_INDIVIDUAL = 'Pinterest ya no muestra pins individuales sin sesi\u00f3n iniciada. Prob\u00e1 con una b\u00fasqueda, ej: pin gatos';

let _sesion = null;

async function obtenerSesion() {
  if (_sesion && Date.now() - _sesion.t < 8 * 60 * 1000) return _sesion;
  const res = await axios.get('https://www.pinterest.com/', {
    headers: {
      'User-Agent': UA,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8'
    },
    timeout: 10000
  });
  const cookies = (res.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');
  const csrf = (cookies.match(/csrftoken=([^;]+)/) || [])[1] || '';
  if (!cookies || !csrf) throw new Error('No se pudo iniciar la sesi\u00f3n an\u00f3nima de Pinterest.');
  _sesion = { cookies, csrf, t: Date.now() };
  return _sesion;
}

function esEnlacePin(input) {
  return input.includes('pinterest.com/pin/') || input.includes('pin.it/');
}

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

export async function pinsearch(query, limit = 50) {
  const results = await buscarPines(query, Math.max(limit, 25));
  const items = [];
  const seen = new Set();
  for (const pin of results) {
    if (items.length >= limit) break;
    if (!pin?.id || seen.has(pin.id)) continue;
    const image = pin.images?.orig?.url || pin.images?.['736x']?.url || pin.images?.['564x']?.url;
    if (!image) continue;
    seen.add(pin.id);
    items.push({ id: pin.id, pinId: pin.id, image, url: `https://www.pinterest.com/pin/${pin.id}/` });
  }
  if (!items.length) throw new Error('Sin resultados en Pinterest.');
  return items;
}

function extraerVideos(results, limit) {
  const json = JSON.stringify(results);
  const todas = [...new Set(json.match(/https:\/\/v\d+\.pinimg\.com\/[^"\\]+\.mp4/g) || [])];
  if (!todas.length) throw new Error('Sin videos encontrados en Pinterest.');
  const hd = todas.filter((url) => url.includes('/720p/'));
  const resto = todas.filter((url) => !url.includes('/720p/'));
  return [...hd, ...resto].slice(0, limit).map((video, i) => ({ index: i + 1, video }));
}

export async function pinvid(input, limit = 5) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('Debes indicar una b\u00fasqueda de videos.');
  if (esEnlacePin(input)) throw new Error(ERROR_PIN_INDIVIDUAL);
  try {
    return extraerVideos(await buscarPines(input, 50, 'pins'), limit);
  } catch (e) {
    if (e.message !== 'Sin videos encontrados en Pinterest.') throw e;
    return extraerVideos(await buscarPines(input, 50, 'videos'), limit);
  }
}

export async function pinimg(input, limit = 20) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('Debes indicar un pin o una b\u00fasqueda.');
  if (esEnlacePin(input)) throw new Error(ERROR_PIN_INDIVIDUAL);
  return pinsearch(input, limit);
}

export async function pinFetchBuffer(url) {
  const { data } = await axios.get(url, {
    headers: IMG_HEADERS,
    responseType: 'arraybuffer',
    timeout: 10000
  });
  return Buffer.from(data);
}
