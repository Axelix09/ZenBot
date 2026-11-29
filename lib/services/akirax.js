// Cliente de la API Client de Pterodactyl (panel de Akirax).
// Rutas verificadas en la documentación oficial del panel:
//   GET  /api/client
//   GET  /api/client/permissions
//   GET  /api/client/servers/{server}
//   GET  /api/client/servers/{server}/resources
//   GET  /api/client/servers/{server}/activity
//   GET  /api/client/servers/{server}/websocket   (token para consola/logs)
//   POST /api/client/servers/{server}/power       { signal: start|stop|restart|kill }
// La API Client NO crea servidores ni administra allocations/nodos: eso es
// exclusivo de la API Application, que este servicio no utiliza.

const PANEL = String(process.env.AKIRAX_PANEL_URL || '').replace(/\/+$/, '');
const API_KEY = String(process.env.AKIRAX_API_KEY || '');
const SERVER_ID = String(process.env.AKIRAX_SERVER_ID || '').trim();
const TIMEOUT_MS = 15000;

export const POWER_SIGNALS = ['start', 'stop', 'restart', 'kill'];

export class AkiraxError extends Error {
  constructor(message, { status = 0, code = 'akirax_error' } = {}) {
    super(message);
    this.name = 'AkiraxError';
    this.status = status;
    this.code = code;
  }
}

export const akiraxConfigured = () => Boolean(PANEL && API_KEY);
export const configuredServerId = () => SERVER_ID || null;

const explain = (status) => {
  if (status === 401) return { code: 'akirax_unauthorized', message: 'Akirax rechazó la API Key. Verificá AKIRAX_API_KEY.' };
  if (status === 403) return { code: 'akirax_forbidden', message: 'La API Key de Akirax no tiene permiso para esa operación.' };
  if (status === 404) return { code: 'akirax_not_found', message: 'El servidor o recurso no existe en Akirax.' };
  if (status === 429) return { code: 'akirax_rate_limited', message: 'Akirax limitó las peticiones. Esperá un momento.' };
  if (status >= 500) return { code: 'akirax_unavailable', message: 'El panel de Akirax no respondió correctamente.' };
  return { code: 'akirax_error', message: 'Akirax rechazó la solicitud.' };
};

const request = async (path, { method = 'GET', body, timeout = TIMEOUT_MS } = {}) => {
  if (!akiraxConfigured()) {
    throw new AkiraxError('Akirax no está configurado en este servidor.', { code: 'akirax_not_configured' });
  }

  let response;
  try {
    response = await fetch(`${PANEL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        Accept: 'Application/vnd.pterodactyl.v1+json',
        'Content-Type': 'application/json'
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeout)
    });
  } catch (error) {
    const isTimeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    throw new AkiraxError(
      isTimeout ? 'El panel de Akirax tardó demasiado en responder.' : 'No se pudo contactar al panel de Akirax.',
      { code: isTimeout ? 'akirax_timeout' : 'akirax_unreachable' }
    );
  }

  if (!response.ok) {
    const info = explain(response.status);
    throw new AkiraxError(info.message, { status: response.status, code: info.code });
  }

  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new AkiraxError('Akirax devolvió una respuesta inesperada.', { code: 'akirax_bad_response' });
  }
};

const attrs = (payload) => payload?.attributes ?? payload;

const mapServer = (server) => ({
  identifier: server.identifier ?? null,
  uuid: server.uuid ?? null,
  name: server.name ?? 'Servidor',
  description: server.description ?? '',
  status: server.status ?? null,
  suspended: Boolean(server.is_suspended),
  installing: Boolean(server.is_installing),
  owner: Boolean(server.server_owner),
  limits: server.limits ?? null,
  node: server.node ?? null
});

export const listServers = async () => {
  const payload = await request('/api/client?per_page=100');
  const data = Array.isArray(payload?.data) ? payload.data : [];
  return data.map((entry) => mapServer(attrs(entry)));
};

// Acepta el identificador corto o el UUID configurado. Si no hay
// AKIRAX_SERVER_ID, usa el primer servidor que la cuenta puede ver.
export const resolveServerId = async () => {
  if (SERVER_ID) return SERVER_ID;
  const servers = await listServers();
  const first = servers[0];
  if (!first) {
    throw new AkiraxError('La cuenta de Akirax no tiene servidores visibles.', { code: 'akirax_no_servers' });
  }
  return first.identifier || first.uuid;
};

export const getServer = async (serverId) => {
  const id = serverId || (await resolveServerId());
  const payload = await request(`/api/client/servers/${encodeURIComponent(id)}`);
  return mapServer(attrs(payload));
};

export const getResources = async (serverId) => {
  const id = serverId || (await resolveServerId());
  const payload = await request(`/api/client/servers/${encodeURIComponent(id)}/resources`);
  const data = attrs(payload) || {};
  return {
    state: data.current_state ?? 'unknown',
    suspended: Boolean(data.is_suspended),
    memoryBytes: Number(data.resources?.memory_bytes || 0),
    memoryLimitBytes: Number(data.resources?.memory_limit_bytes || 0),
    cpuPercent: Number(data.resources?.cpu_absolute || 0),
    diskBytes: Number(data.resources?.disk_bytes || 0),
    networkRxBytes: Number(data.resources?.network_rx_bytes || 0),
    networkTxBytes: Number(data.resources?.network_tx_bytes || 0),
    uptimeMs: Number(data.resources?.uptime || 0)
  };
};

export const power = async (signal, serverId) => {
  const action = String(signal || '').toLowerCase();
  if (!POWER_SIGNALS.includes(action)) {
    throw new AkiraxError('Acción de energía no válida.', { code: 'akirax_bad_signal' });
  }
  const id = serverId || (await resolveServerId());
  await request(`/api/client/servers/${encodeURIComponent(id)}/power`, {
    method: 'POST',
    body: { signal: action }
  });
  return { signal: action, server: id };
};

export const getPermissions = async () => {
  const payload = await request('/api/client/permissions');
  return attrs(payload) || {};
};

export const getActivity = async (serverId, { page = 1 } = {}) => {
  const id = serverId || (await resolveServerId());
  const payload = await request(`/api/client/servers/${encodeURIComponent(id)}/activity?page=${Number(page) || 1}`);
  const data = Array.isArray(payload?.data) ? payload.data : [];
  return data.map((entry) => {
    const item = attrs(entry) || {};
    return {
      event: item.event ?? 'activity',
      timestamp: item.timestamp ?? null,
      actor: item.actor?.username ?? item.actor?.email ?? null,
      metadata: item.metadata ?? null
    };
  });
};

// La consola de Pterodactyl no tiene endpoint REST de logs: se obtiene un
// token por REST y los logs llegan por WebSocket. Se usa el WebSocket nativo
// de Node (>= 22) y se devuelven solo las últimas líneas.
export const collectConsoleLogs = async (serverId, { durationMs = 3500, limit = 200 } = {}) => {
  if (typeof WebSocket !== 'function') {
    throw new AkiraxError('Este Node no tiene WebSocket nativo; los logs requieren Node 22 o superior.', {
      code: 'akirax_ws_unavailable'
    });
  }

  const id = serverId || (await resolveServerId());
  const payload = await request(`/api/client/servers/${encodeURIComponent(id)}/websocket`);
  const details = attrs(payload) || {};
  const token = details.token;
  const socketUrl = details.socket;
  if (!token || !socketUrl) {
    throw new AkiraxError('Akirax no devolvió credenciales de consola.', { code: 'akirax_console_denied' });
  }

  const url = `${socketUrl}/api/servers/${encodeURIComponent(details.uuid || id)}/ws`;
  const lines = [];

  return await new Promise((resolve, reject) => {
    let settled = false;
    const socket = new WebSocket(url);
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        socket.close();
      } catch {}
      if (error && !lines.length) reject(error);
      else resolve({ lines: lines.slice(-limit), truncated: lines.length > limit });
    };
    const timer = setTimeout(() => finish(), durationMs);

    socket.addEventListener('open', () => {
      socket.send(JSON.stringify({ event: 'auth', args: [token] }));
    });
    socket.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (message.event === 'auth success') {
        socket.send(JSON.stringify({ event: 'send logs', args: [null] }));
      } else if (message.event === 'console output' && Array.isArray(message.args)) {
        for (const line of message.args) if (typeof line === 'string') lines.push(line.slice(0, 2000));
      } else if (message.event === 'token expiring') {
        socket.send(JSON.stringify({ event: 'auth', args: [token] }));
      }
    });
    socket.addEventListener('error', () => finish(new AkiraxError('No se pudo abrir la consola de Akirax.', {
      code: 'akirax_console_error'
    })));
    socket.addEventListener('close', () => finish());
  });
};
