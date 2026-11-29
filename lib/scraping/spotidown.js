import axios from 'axios';
import * as cheerio from 'cheerio';

const UA = 'Mozilla/5.0 (Linux; Android 11; Redmi Note 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const BASE_URL = 'https://spotidown.app';
const REFERER = `${BASE_URL}/en7`;
const DEBUG = process.env.SPOTIDOWN_DEBUG === '1';

const http = axios.create({
  timeout: 25000,
  maxRedirects: 5,
  validateStatus: () => true
});

function log(...args) {
  if (DEBUG) console.error('[spotidown]', ...args);
}

function buildHeaders(cookies, contentType = 'application/x-www-form-urlencoded') {
  const headers = {
    'User-Agent': UA,
    Accept: 'application/json, text/javascript, */*; q=0.01',
    'Accept-Language': 'en-US,en;q=0.9',
    Referer: REFERER,
    Origin: BASE_URL,
    'X-Requested-With': 'XMLHttpRequest'
  };
  if (contentType) headers['Content-Type'] = contentType;
  if (cookies) headers.Cookie = cookies;
  return headers;
}

function mergeCookies(current, setCookie) {
  const jar = new Map();
  for (const part of (current || '').split('; ').filter(Boolean)) {
    const [key, ...value] = part.split('=');
    jar.set(key, value.join('='));
  }
  for (const cookie of setCookie || []) {
    const [key, ...value] = cookie.split(';')[0].split('=');
    jar.set(key.trim(), value.join('='));
  }
  return [...jar.entries()].map(([key, value]) => `${key}=${value}`).join('; ');
}

function multipartBody(fields) {
  const boundary = `----WebKitFormBoundary${Math.random().toString(36).slice(2)}`;
  const body = Object.entries(fields)
    .map(([key, value]) => `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`)
    .join('') + `--${boundary}--\r\n`;
  return { body, contentType: `multipart/form-data; boundary=${boundary}` };
}

function parseJson(data) {
  if (data && typeof data === 'object') return data;
  if (typeof data !== 'string') return null;
  try { return JSON.parse(data); } catch { return null; }
}

function isChallenge(status, body) {
  const text = typeof body === 'string' ? body : '';
  return status === 403 || status === 503 || /cf-chl|Just a moment|cf-browser-verification/i.test(text);
}

function collectInputs($, scope) {
  const fields = {};
  scope.find('input[name]').each((_, element) => {
    const name = $(element).attr('name');
    if (name) fields[name] = $(element).attr('value') ?? '';
  });
  return fields;
}

function absolute(raw) {
  try { return new URL(raw, BASE_URL).toString(); } catch { return null; }
}

function extractLinks($t) {
  const links = [];
  $t('a[href], [data-url], [data-href]').each((_, element) => {
    const raw = $t(element).attr('href') || $t(element).attr('data-url') || $t(element).attr('data-href') || '';
    if (!raw || raw.startsWith('#') || raw.startsWith('javascript')) return;
    const url = absolute(raw);
    if (!url) return;
    links.push({ label: ($t(element).text() || '').replace(/\s+/g, ' ').trim(), url });
  });
  return links;
}

async function trySpotiDown(url, isRetry = false) {
  let cookies = '';
  const entry = await http.get(REFERER, { headers: { 'User-Agent': UA } });
  cookies = mergeCookies(cookies, entry.headers['set-cookie']);
  log('entry', entry.status);

  const { data: rawAction, status: statusAction, headers: actionHeaders } = await http.post(
    `${BASE_URL}/action`,
    new URLSearchParams({ url, 'g-recaptcha-response': '' }),
    { headers: buildHeaders(cookies) }
  );
  cookies = mergeCookies(cookies, actionHeaders['set-cookie']);

  if (isChallenge(statusAction, rawAction)) throw new Error('El sitio está bloqueando la petición (Cloudflare/anti-bot).');
  const actionData = parseJson(rawAction);
  if (statusAction !== 200 || actionData?.error || !actionData?.data) {
    if (!isRetry) return trySpotiDown(url, true);
    throw new Error(actionData?.message || 'Error al procesar el enlace.');
  }

  const $r = cheerio.load(actionData.data);
  const trackForm = $r('form').filter((_, form) => $r(form).find('input[name="data"]').length > 0).first();
  const formScope = trackForm.length ? trackForm : $r('form').first();
  const trackFields = collectInputs($r, formScope);
  if (!trackFields.data) {
    if (!isRetry) return trySpotiDown(url, true);
    throw new Error('No se pudo obtener información del track.');
  }

  let trackInfo = {};
  try { trackInfo = JSON.parse(Buffer.from(trackFields.data, 'base64').toString()); } catch { log('data no decodificable'); }

  const htmlName = $r('h3[itemprop="name"] .hover-underline').first().attr('title') || null;
  const htmlCover = $r('.spotidown-downloader-left img').first().attr('src') || null;
  const trackAction = absolute(formScope.attr('action') || '/action/track');
  const mp = multipartBody(trackFields);
  const attempts = [
    { body: mp.body, headers: buildHeaders(cookies, mp.contentType) },
    { body: new URLSearchParams(trackFields), headers: buildHeaders(cookies) }
  ];

  let trackData = null;
  let lastMessage = 'Error al generar enlace MP3.';
  for (const attempt of attempts) {
    const { data: rawTrack, status: statusTrack } = await http.post(trackAction, attempt.body, { headers: attempt.headers });
    const parsed = parseJson(rawTrack);
    if (statusTrack === 200 && parsed && !parsed.error && parsed.data) {
      trackData = parsed;
      break;
    }
    lastMessage = parsed?.message || lastMessage;
  }
  if (!trackData) throw new Error(lastMessage);

  const $t = cheerio.load(trackData.data);
  const links = extractLinks($t);
  const isCover = link => /cover|portada|imagen|image/i.test(link.label) || /cover|scdn\.co/i.test(link.url);
  const mp3 = links.find(link => /mp3/i.test(link.label))?.url || links.find(link => !isCover(link))?.url || null;
  const coverHd = links.find(isCover)?.url || null;

  return {
    name: trackInfo.name || htmlName,
    artist: trackInfo.artist,
    album: trackInfo.album,
    duration: trackInfo.duration,
    year: trackInfo.date,
    cover: trackInfo.cover || htmlCover,
    mp3,
    coverHd
  };
}

export async function spotidownTrack(url) {
  if (!url || typeof url !== 'string' || !url.includes('spotify.com/track')) {
    throw new Error('URL inválida. Debe ser un link de track de Spotify.');
  }

  try {
    const result = await trySpotiDown(url);
    if (!result.mp3) throw new Error('No se encontró el enlace de descarga MP3.');
    return result;
  } catch (primaryError) {
    log('primary error', primaryError.message);
    throw primaryError;
  }
}
