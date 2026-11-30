import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { adminEnabled, loginAdmin, verifyAdminToken } from './admin-auth.js';
import * as store from '../services/admin-store.js';
import * as akirax from '../services/akirax.js';
import { getSubBotSettings, updateSubBotSettings } from '../runtime/subbot-settings.js';
import { getSubBotStats } from '../runtime/subbot-stats.js';

// Servicio HTTP interno de ZenBot. Lo consumen, por separado:
//   1. LuxInfinity (token de servicio: ZENBOT_SERVICE_TOKEN).
//   2. El panel administrativo (sesión firmada con ZENBOT_ADMIN_PASSWORD).
// La API Client de Akirax se consulta solo desde acá; nunca desde el navegador.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ADMIN_DIR = path.resolve(HERE, '../../public/admin');
const SERVICE_TOKEN = String(process.env.ZENBOT_SERVICE_TOKEN || '');
const MAX_BODY_BYTES = 64 * 1024;

const RATE = {
  portal: { windowMs: 10 * 60 * 1000, max: 25 },
  login: { windowMs: 15 * 60 * 1000, max: 8 },
  admin: { windowMs: 60 * 1000, max: 180 },
  suggestion: { windowMs: 60 * 60 * 1000, max: 5 }
};

const hits = new Map();
const cleanup = setInterval(() => {
  const now = Date.now();
  for (const [key, list] of hits) {
    const kept = list.filter((time) => now - time < 15 * 60 * 1000);
    if (kept.length) hits.set(key, kept);
    else hits.delete(key);
  }
}, 60 * 1000);
cleanup.unref?.();

let managerPromise = null;
const manager = () => (managerPromise ||= import('../services/subbot-manager.js'));
let subbotsPromise = null;
const subbots = () => (subbotsPromise ||= import('../services/subbots.js'));

const send = (res, status, payload, headers = {}) => {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...headers,
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
};

const fail = (res, status, message, code = 'error', extra = {}) =>
  send(res, status, { ok: false, error: { code, message, ...extra } });

const methodOf = (req) => String(req.method || 'GET').toUpperCase();
const urlOf = (req) => new URL(req.url || '/', 'http://internal');

const clientIp = (req) => {
  if (String(process.env.ZENBOT_TRUST_PROXY || '') === '1') {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (forwarded) return forwarded;
  }
  return req.socket?.remoteAddress || 'unknown';
};

const allowedOrigin = (origin) => {
  const list = String(process.env.ZENBOT_ALLOWED_ORIGINS || '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return list.includes(String(origin || '').replace(/\/+$/, ''));
};

const rateLimited = (bucket, key) => {
  const rule = RATE[bucket];
  const id = `${bucket}:${key}`;
  const now = Date.now();
  const list = (hits.get(id) || []).filter((time) => now - time < rule.windowMs);
  if (list.length >= rule.max) {
    hits.set(id, list);
    return { limited: true, retryAfterSeconds: Math.ceil((rule.windowMs - (now - list[0])) / 1000) };
  }
  list.push(now);
  hits.set(id, list);
  return { limited: false };
};

const bearer = (req) => {
  const header = String(req.headers.authorization || '');
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
};

const requireService = (req, res) => {
  if (!SERVICE_TOKEN) {
    fail(res, 503, 'El servicio interno no tiene ZENBOT_SERVICE_TOKEN configurado.', 'service_disabled');
    return false;
  }
  const token = bearer(req);
  if (!token || token.length !== SERVICE_TOKEN.length) {
    fail(res, 401, 'Token de servicio inválido.', 'unauthorized');
    return false;
  }
  const a = Buffer.from(token);
  const b = Buffer.from(SERVICE_TOKEN);
  // Comparación en tiempo constante.
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) diff |= a[index] ^ b[index];
  if (diff !== 0) {
    fail(res, 401, 'Token de servicio inválido.', 'unauthorized');
    return false;
  }
  return true;
};

const requireAdmin = (req, res) => {
  if (!adminEnabled()) {
    fail(res, 503, 'El panel administrativo no está configurado.', 'admin_disabled');
    return false;
  }
  if (!verifyAdminToken(bearer(req))) {
    fail(res, 401, 'Sesión administrativa vencida o inválida.', 'unauthorized');
    return false;
  }
  return true;
};

const readJson = (req) =>
  new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Cuerpo de la solicitud demasiado grande.'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? parsed : {});
      } catch {
        reject(Object.assign(new Error('JSON inválido.'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });

const validNumber = (value) => /^\d{8,15}$/.test(String(value || '').replace(/\D/g, ''));
const numberParam = (value) => String(value || '').replace(/\D/g, '');

const handleError = (res, error) => {
  const status = Number(error?.status) || (error?.code === 'invalid_number' ? 400 : 500);
  if (status >= 500) console.error('[internal-api]', error?.stack || error?.message || error);
  const message = status >= 500 ? 'Error interno del servicio.' : String(error?.message || 'Solicitud inválida.');
  fail(res, status, message, error?.code || 'error');
};

// ---------------------------------------------------------------- portal

const portalRequestCode = async (req, res) => {
  if (!requireService(req, res)) return;
  const limit = rateLimited('portal', clientIp(req));
  if (limit.limited) {
    return fail(res, 429, 'Demasiadas solicitudes. Probá en unos minutos.', 'rate_limited', {
      retryAfterSeconds: limit.retryAfterSeconds
    });
  }

  const body = await readJson(req);
  const number = numberParam(body.number);
  if (!validNumber(number)) {
    return fail(res, 400, 'Ingresá el número con código de país, sin + ni espacios.', 'invalid_number');
  }

  const svc = await manager();
  const result = await svc.requestPairing(number, { actor: 'portal', source: 'portal' });
  if (!result.ok) {
    const status = ['rate_limited', 'cooldown'].includes(result.code) ? 429 : 409;
    return send(res, status, { ok: false, error: { code: result.code, message: result.message }, status: result.status || null });
  }

  // El código de vinculación nunca se registra en logs ni se persiste.
  return send(res, 200, {
    ok: true,
    status: result.status,
    number,
    code: result.code || null,
    expiresAt: result.expiresAt || null,
    message: result.message || '',
    manageToken: store.ensureManageToken(number)
  });
};

const portalStatus = async (req, res) => {
  if (!requireService(req, res)) return;
  const limit = rateLimited('portal', clientIp(req));
  if (limit.limited) return fail(res, 429, 'Demasiadas solicitudes.', 'rate_limited');

  const number = numberParam(urlOf(req).searchParams.get('number'));
  if (!validNumber(number)) return fail(res, 400, 'Número inválido.', 'invalid_number');

  const svc = await manager();
  const status = svc.getStatus(number);
  if (!status) return fail(res, 404, 'Sin datos para ese número.', 'not_found');
  const manageToken = status.hasSession ? (store.ensureManageToken(number) || null) : null;
  return send(res, 200, { ok: true, ...status, manageToken });
};

// ------------------------------------------------------------- mi bot (portal)

RATE.manage = { windowMs: 60 * 1000, max: 60 };

const MANAGE_ACTIONS = {
  reconnect: 'restartInstance',
  pause: 'pauseInstance',
  resume: 'resumeInstance',
  delete: 'removeInstance'
};

let soulPromise = null;
const soul = () => (soulPromise ||= import('../../soul.js'));

const commandCatalog = async () => {
  try {
    const { Soul } = await soul();
    const categories = new Map();
    for (const cmd of Soul.commands.values()) {
      if (!cmd?.name || cmd?.hidden) continue;
      const category = cmd.categoryName || 'Otros';
      if (!categories.has(category)) categories.set(category, new Set());
      categories.get(category).add(cmd.name);
    }
    return [...categories.entries()]
      .map(([category, commands]) => ({ category, commands: [...commands].sort() }))
      .sort((a, b) => a.category.localeCompare(b.category));
  } catch {
    return [];
  }
};

const manageAuth = (req, res, number, token) => {
  if (!validNumber(number) || !store.manageTokenMatches(number, token)) {
    fail(res, 401, 'La sesión de administración no es válida. Pedí un código nuevo en el portal.', 'invalid_manage_token');
    return false;
  }
  return true;
};

const portalInstance = async (req, res) => {
  if (!requireService(req, res)) return;
  const limit = rateLimited('manage', clientIp(req));
  if (limit.limited) return fail(res, 429, 'Demasiadas solicitudes.', 'rate_limited');

  const params = urlOf(req).searchParams;
  const number = numberParam(params.get('number'));
  if (!manageAuth(req, res, number, params.get('token'))) return;

  const svc = await manager();
  const instance = svc.getInstance(number);
  if (!instance) return fail(res, 404, 'Sin datos para ese número.', 'not_found');

  let groups = null;
  try {
    groups = await (await subbots()).listSubBotGroups(number);
  } catch {}

  let stats = null;
  try {
    stats = getSubBotStats(number);
  } catch {}

  return send(res, 200, {
    ok: true,
    ...instance,
    settings: getSubBotSettings(number),
    catalog: await commandCatalog(),
    groups,
    stats
  });
};

const portalInstanceSettings = async (req, res) => {
  if (!requireService(req, res)) return;
  const limit = rateLimited('manage', clientIp(req));
  if (limit.limited) return fail(res, 429, 'Demasiadas solicitudes.', 'rate_limited');

  const body = await readJson(req);
  const number = numberParam(body.number);
  if (!manageAuth(req, res, number, body.token)) return;

  const result = updateSubBotSettings(number, body.settings ?? {});
  if (!result.ok) return fail(res, 400, result.message, 'invalid_settings');

  store.addAudit({ actor: 'portal', action: 'instance.settings', target: number });
  return send(res, 200, { ok: true, settings: result.settings });
};

const portalSuggestion = async (req, res) => {
  if (!requireService(req, res)) return;
  const limit = rateLimited('suggestion', clientIp(req));
  if (limit.limited) {
    return fail(res, 429, 'Ya enviaste varias sugerencias. Probá más tarde.', 'rate_limited');
  }

  const body = await readJson(req);
  const number = numberParam(body.number);
  if (!manageAuth(req, res, number, body.token)) return;

  const message = String(body.message ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 500);
  if (message.length < 5) return fail(res, 400, 'Contanos un poco más (mínimo 5 caracteres).', 'invalid_message');

  const suggestion = store.addSuggestion(number, message);
  if (!suggestion) return fail(res, 400, 'No se pudo registrar la sugerencia.', 'invalid_message');

  store.addAudit({ actor: 'portal', action: 'suggestion.new', target: number });
  return send(res, 200, { ok: true, suggestion });
};

const adminSuggestions = async (_req, res) => {
  const suggestions = store.listSuggestions();
  return send(res, 200, {
    ok: true,
    suggestions,
    unread: suggestions.filter((item) => !item.read).length
  });
};

const adminSuggestionsRead = async (req, res) => {
  const body = await readJson(req);
  const changed = store.markSuggestionsRead(Array.isArray(body.ids) ? body.ids : null);
  return send(res, 200, { ok: true, changed });
};

const portalInstanceAction = async (req, res) => {
  if (!requireService(req, res)) return;
  const limit = rateLimited('manage', clientIp(req));
  if (limit.limited) return fail(res, 429, 'Demasiadas solicitudes.', 'rate_limited');

  const body = await readJson(req);
  const number = numberParam(body.number);
  if (!manageAuth(req, res, number, body.token)) return;

  const handler = MANAGE_ACTIONS[String(body.action || '')];
  if (!handler) return fail(res, 400, 'Acción desconocida.', 'invalid_action');

  const svc = await manager();
  const result = await svc[handler](number, 'portal');
  if (!result.ok) return fail(res, 409, result.message || 'No se pudo completar la operación.', result.code || 'conflict');

  store.addAudit({ actor: 'portal', action: `instance.${body.action}`, target: number });
  return send(res, 200, { ok: true, ...(result.instance ? { instance: result.instance } : {}) });
};

// ---------------------------------------------------------------- admin

const adminLogin = async (req, res) => {
  const ip = clientIp(req);
  const limit = rateLimited('login', ip);
  if (limit.limited) {
    store.addAudit({ actor: 'admin', action: 'admin.login.blocked', detail: `rate limit desde ${ip}` });
    return fail(res, 429, 'Demasiados intentos. Esperá unos minutos.', 'rate_limited');
  }
  const body = await readJson(req);
  const password = typeof body?.password === 'string' ? body.password.slice(0, 200) : '';
  const result = loginAdmin(password);
  if (!result.ok) {
    store.addAudit({ actor: 'admin', action: 'admin.login.failed', detail: `desde ${ip}` });
    return fail(res, 401, result.message, result.code);
  }
  store.addAudit({ actor: 'admin', action: 'admin.login', detail: `desde ${ip}` });
  return send(res, 200, { ok: true, token: result.token, expiresAt: result.expiresAt });
};

const adminOverview = async (req, res) => {
  const svc = await manager();
  return send(res, 200, {
    ok: true,
    system: svc.systemStatus(),
    errors: svc.recentErrors(10),
    settings: store.getSettings(),
    limits: store.getLimits(),
    audit: store.listAudit(8),
    akirax: {
      configured: akirax.akiraxConfigured(),
      serverId: akirax.configuredServerId()
    }
  });
};

const adminSubbots = async (req, res) => {
  const params = urlOf(req).searchParams;
  const svc = await manager();
  return send(res, 200, {
    ok: true,
    instances: svc.listInstances({
      q: params.get('q') || '',
      status: params.get('status') || ''
    }),
    counts: svc.systemStatus().counts
  });
};

const adminAction = async (req, res, action) => {
  const params = urlOf(req).searchParams;
  const number = numberParam(params.get('number')) || numberParam(urlOf(req).pathname.split('/').at(-2));
  const svc = await manager();
  const result = await action(svc, number);
  if (!result.ok) return fail(res, 409, result.message || 'No se pudo completar la operación.', result.code || 'conflict');
  return send(res, 200, { ok: true, ...result });
};

const adminLimitsGet = async (_req, res) => send(res, 200, { ok: true, ...store.getLimits() });
const adminLimitsPut = async (req, res) => {
  const body = await readJson(req);
  const result = store.updateLimits(body);
  return send(res, 200, { ok: true, ...result });
};

const adminSettingsGet = async (_req, res) =>
  send(res, 200, { ok: true, ...store.getSettings(), portalUrl: store.getSettings().portalUrl });
const adminSettingsPut = async (req, res) => {
  const body = await readJson(req);
  const result = store.updateSettings(body);
  return send(res, 200, { ok: true, ...result });
};

const adminSessions = async (_req, res) => {
  const svc = await manager();
  const instances = svc.listInstances().map((item) => ({
    number: item.number,
    status: item.status,
    hasSession: item.hasSession,
    connected: item.connected,
    paused: item.paused,
    lastConnectionAt: item.lastConnectionAt,
    lastError: item.lastError,
    lastErrorAt: item.lastErrorAt
  }));
  return send(res, 200, { ok: true, sessions: instances });
};

const adminAudit = async (req, res) =>
  send(res, 200, { ok: true, entries: store.listAudit(Number(urlOf(req).searchParams.get('limit')) || 100) });

const adminErrors = async (req, res) => {
  const svc = await manager();
  return send(res, 200, { ok: true, errors: svc.recentErrors(Number(urlOf(req).searchParams.get('limit')) || 30) });
};

const akiraxGuard = (res) => {
  if (!akirax.akiraxConfigured()) {
    fail(res, 503, 'Akirax no está configurado (faltan AKIRAX_PANEL_URL y AKIRAX_API_KEY).', 'akirax_not_configured');
    return false;
  }
  return true;
};

const akiraxServers = async (_req, res) => {
  if (!akiraxGuard(res)) return;
  return send(res, 200, { ok: true, servers: await akirax.listServers(), serverId: akirax.configuredServerId() });
};

const akiraxServerInfo = async (_req, res) => {
  if (!akiraxGuard(res)) return;
  const [server, resources] = await Promise.all([akirax.getServer(), akirax.getResources()]);
  return send(res, 200, { ok: true, server, resources });
};

const akiraxPower = async (req, res) => {
  if (!akiraxGuard(res)) return;
  const body = await readJson(req);
  const result = await akirax.power(body.signal);
  store.addAudit({ actor: 'admin', action: `akirax.power.${result.signal}` });
  return send(res, 200, { ok: true, ...result });
};

const akiraxLogs = async (req, res) => {
  if (!akiraxGuard(res)) return;
  const lines = Math.min(400, Math.max(20, Number(urlOf(req).searchParams.get('lines')) || 150));
  const logs = await akirax.collectConsoleLogs(undefined, { limit: lines });
  return send(res, 200, { ok: true, ...logs });
};

const akiraxPermissions = async (_req, res) => {
  if (!akiraxGuard(res)) return;
  return send(res, 200, { ok: true, permissions: await akirax.getPermissions() });
};

const akiraxActivity = async (_req, res) => {
  if (!akiraxGuard(res)) return;
  return send(res, 200, { ok: true, activity: await akirax.getActivity() });
};

// ---------------------------------------------------------------- static

const ADMIN_FILES = {
  '/admin': ['index.html', 'text/html; charset=utf-8'],
  '/admin/': ['index.html', 'text/html; charset=utf-8'],
  '/admin/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/admin/styles.css': ['styles.css', 'text/css; charset=utf-8']
};

const serveAdmin = (req, res, entry) => {
  const [file, type] = entry;
  const target = path.join(ADMIN_DIR, file);
  if (!target.startsWith(ADMIN_DIR)) return fail(res, 404, 'No encontrado.', 'not_found');

  fs.readFile(target, (error, content) => {
    if (error) return fail(res, 404, 'El panel aún no está instalado.', 'not_found');
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    });
    res.end(content);
  });
};

// ---------------------------------------------------------------- router

const handler = async (req, res) => {
  const { pathname } = urlOf(req);
  const method = methodOf(req);

  const origin = req.headers.origin;
  if (origin && allowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Vary', 'Origin');
  }
  if (method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  try {
    if (ADMIN_FILES[pathname] && method === 'GET') return serveAdmin(req, res, ADMIN_FILES[pathname]);

    if (pathname === '/api/health' && method === 'GET') {
      return send(res, 200, {
        ok: true,
        service: 'zenbot-internal',
        admin: adminEnabled(),
        akirax: akirax.akiraxConfigured()
      });
    }

    // Portal (LuxInfinity)
    if (pathname === '/api/zenbot/link/request' && method === 'POST') return await portalRequestCode(req, res);
    if (pathname === '/api/zenbot/link/status' && method === 'GET') return await portalStatus(req, res);
    if (pathname === '/api/zenbot/instance' && method === 'GET') return await portalInstance(req, res);
    if (pathname === '/api/zenbot/instance/settings' && method === 'PUT') return await portalInstanceSettings(req, res);
    if (pathname === '/api/zenbot/instance/action' && method === 'POST') return await portalInstanceAction(req, res);
    if (pathname === '/api/zenbot/suggestion' && method === 'POST') return await portalSuggestion(req, res);

    // Autenticación administrativa
    if (pathname === '/api/admin/login' && method === 'POST') return await adminLogin(req, res);
    if (pathname.startsWith('/api/admin/')) {
      if (!requireAdmin(req, res)) return;
      const adminLimit = rateLimited('admin', clientIp(req));
      if (adminLimit.limited) return fail(res, 429, 'Demasiadas operaciones.', 'rate_limited');

      if (pathname === '/api/admin/overview' && method === 'GET') return await adminOverview(req, res);
      if (pathname === '/api/admin/subbots' && method === 'GET') return await adminSubbots(req, res);
      if (pathname === '/api/admin/sessions' && method === 'GET') return await adminSessions(req, res);
      if (pathname === '/api/admin/limits' && method === 'GET') return await adminLimitsGet(req, res);
      if (pathname === '/api/admin/limits' && method === 'PUT') return await adminLimitsPut(req, res);
      if (pathname === '/api/admin/settings' && method === 'GET') return await adminSettingsGet(req, res);
      if (pathname === '/api/admin/settings' && method === 'PUT') return await adminSettingsPut(req, res);
      if (pathname === '/api/admin/audit' && method === 'GET') return await adminAudit(req, res);
      if (pathname === '/api/admin/errors' && method === 'GET') return await adminErrors(req, res);
      if (pathname === '/api/admin/suggestions' && method === 'GET') return await adminSuggestions(req, res);
      if (pathname === '/api/admin/suggestions/read' && method === 'POST') return await adminSuggestionsRead(req, res);

      const action = pathname.match(/^\/api\/admin\/subbots\/(\d{8,15})\/(pause|resume|restart)$/);
      if (action && method === 'POST') {
        const call = { pause: 'pauseInstance', resume: 'resumeInstance', restart: 'restartInstance' }[action[2]];
        return await adminAction(req, res, (svc, number) => svc[call](number || action[1], 'admin'));
      }

      const reset = pathname.match(/^\/api\/admin\/sessions\/(\d{8,15})\/reset$/);
      if (reset && method === 'POST') {
        return await adminAction(req, res, (svc) => svc.resetSession(reset[1], 'admin'));
      }

      const remove = pathname.match(/^\/api\/admin\/subbots\/(\d{8,15})$/);
      if (remove && method === 'DELETE') {
        return await adminAction(req, res, (svc) => svc.removeInstance(remove[1], 'admin'));
      }

      if (pathname === '/api/admin/akirax/servers' && method === 'GET') return await akiraxServers(req, res);
      if (pathname === '/api/admin/akirax/server' && method === 'GET') return await akiraxServerInfo(req, res);
      if (pathname === '/api/admin/akirax/power' && method === 'POST') return await akiraxPower(req, res);
      if (pathname === '/api/admin/akirax/logs' && method === 'GET') return await akiraxLogs(req, res);
      if (pathname === '/api/admin/akirax/permissions' && method === 'GET') return await akiraxPermissions(req, res);
      if (pathname === '/api/admin/akirax/activity' && method === 'GET') return await akiraxActivity(req, res);

      return fail(res, 404, 'Ruta administrativa no encontrada.', 'not_found');
    }

    return fail(res, 404, 'No encontrado.', 'not_found');
  } catch (error) {
    return handleError(res, error);
  }
};

export const createInternalApi = () => http.createServer((req, res) => {
  handler(req, res).catch((error) => handleError(res, error));
});

export const startInternalApi = ({ port = Number(process.env.ZENBOT_SERVICE_PORT || process.env.PORT) || 8787 } = {}) => {
  const server = createInternalApi();
  server.listen(port, '0.0.0.0', () => {
    console.log(`[internal-api] Escuchando en http://0.0.0.0:${port} (panel: /admin)`);
  });
  server.on('error', (error) => console.error('[internal-api] Error del servidor:', error?.message || error));
  return server;
};
