const $ = (id) => document.getElementById(id);
const state = { token: sessionStorage.getItem('zenbot.admin.token') || '', view: 'overview' };

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

const fmtDate = (value) => {
  if (!value) return '—';
  const date = new Date(Number(value));
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
};

const fmtBytes = (bytes) => {
  const value = Number(bytes) || 0;
  if (!value) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const power = Math.min(units.length - 1, Math.floor(Math.log(value) / Math.log(1024)));
  return `${(value / 1024 ** power).toFixed(power ? 1 : 0)} ${units[power]}`;
};

const fmtDuration = (ms) => {
  const seconds = Math.floor((Number(ms) || 0) / 1000);
  if (!seconds) return '—';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
};

const STATUS_LABEL = {
  connected: 'Conectado',
  starting: 'Iniciando',
  pairing: 'Esperando código',
  stored: 'Sesión guardada',
  paused: 'Pausado',
  none: 'Sin sesión'
};

const pill = (status, extra = '') => {
  const key = status === 'error' ? 'error' : status;
  return `<span class="pill ${esc(key)}">${esc(STATUS_LABEL[status] || extra || status)}</span>`;
};

const banner = (message) => {
  const box = $('global-error');
  if (!message) {
    box.classList.add('hidden');
    box.textContent = '';
    return;
  }
  box.textContent = message;
  box.classList.remove('hidden');
};

const api = async (path, { method = 'GET', body } = {}) => {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (state.token) headers.Authorization = `Bearer ${state.token}`;

  const response = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });

  const data = await response.json().catch(() => null);
  if (response.status === 401 && path !== '/api/admin/login') {
    logout();
    throw new Error('La sesión venció. Volvé a entrar.');
  }
  if (!response.ok || !data || data.ok === false) {
    throw new Error(data?.error?.message || `Error ${response.status}`);
  }
  return data;
};

/* ------------------------------------------------------------ auth */

const showLogin = () => {
  $('login').classList.remove('hidden');
  $('app').classList.add('hidden');
  $('password').focus();
};

const showApp = () => {
  $('login').classList.add('hidden');
  $('app').classList.remove('hidden');
  loadView(state.view);
  checkHealth();
};

const logout = () => {
  state.token = '';
  sessionStorage.removeItem('zenbot.admin.token');
  showLogin();
};

$('login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('login-btn');
  const error = $('login-error');
  error.textContent = '';
  button.disabled = true;
  try {
    const data = await api('/api/admin/login', { method: 'POST', body: { password: $('password').value } });
    state.token = data.token;
    sessionStorage.setItem('zenbot.admin.token', data.token);
    $('password').value = '';
    showApp();
  } catch (loginError) {
    error.textContent = loginError.message;
  } finally {
    button.disabled = false;
  }
});

$('logout').addEventListener('click', logout);

const checkHealth = async () => {
  try {
    const response = await fetch('/api/health');
    const data = await response.json();
    const ok = Boolean(data?.ok);
    $('health-dot').className = `dot ${ok ? 'ok' : 'bad'}`;
    $('health-text').textContent = ok ? 'Servicio en línea' : 'Servicio con problemas';
  } catch {
    $('health-dot').className = 'dot bad';
    $('health-text').textContent = 'Sin conexión';
  }
};

/* ------------------------------------------------------------ overview */

const statCard = (label, value) => `<div class="stat"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;

const loadOverview = async () => {
  const data = await api('/api/admin/overview');
  const { system, akirax: akiraxInfo, errors, audit } = data;
  const counts = system.counts;

  $('stat-cards').innerHTML = [
    statCard('Sub-bots registrados', counts.registered),
    statCard('Activos', counts.running),
    statCard('Conectados', counts.connected),
    statCard('Pausados', counts.paused),
    statCard('Memoria usada', `${system.memory.usedPercent}%`),
    statCard('CPU (1 min)', system.cpu.loadAverage[0])
  ].join('');

  $('akirax-summary').innerHTML = [
    `<div class="item"><span>Configurado</span><strong>${akiraxInfo.configured ? 'Sí' : 'No'}</strong></div>`,
    `<div class="item"><span>Servidor</span><strong>${esc(akiraxInfo.serverId || 'primer servidor visible')}</strong></div>`,
    `<div class="item"><span>Últimas operaciones</span><strong>${audit.length}</strong></div>`,
    `<div class="item"><span>Node</span><strong>${esc(system.node)}</strong></div>`
  ].join('');

  $('overview-errors').innerHTML = errors.length
    ? errors.map((item) => `<div class="item"><span>+${esc(item.number)}</span><strong>${esc(item.error)}</strong></div>`).join('')
    : '<p class="muted">Sin errores registrados.</p>';

  checkHealth();
};

/* ------------------------------------------------------------ subbots */

const runAction = async (path, method = 'POST', confirmText) => {
  if (confirmText && !window.confirm(confirmText)) return;
  banner('');
  try {
    const data = await api(path, { method });
    if (data.token) return;
    await loadView(state.view);
  } catch (error) {
    banner(error.message);
  }
};

const loadSubbots = async () => {
  const q = encodeURIComponent($('sb-search').value.trim());
  const status = encodeURIComponent($('sb-status').value);
  const data = await api(`/api/admin/subbots?q=${q}&status=${status}`);
  const body = $('sb-body');

  if (!data.instances.length) {
    body.innerHTML = '<tr><td colspan="6"><div class="empty">No hay sub-bots que coincidan con el filtro.</div></td></tr>';
    return;
  }

  body.innerHTML = data.instances.map((item) => {
    const actions = [];
    if (item.running) actions.push(`<button class="btn small" data-action="pause" data-number="${esc(item.number)}">Pausar</button>`);
    if (item.hasSession && !item.running) actions.push(`<button class="btn small" data-action="resume" data-number="${esc(item.number)}">Reanudar</button>`);
    if (item.hasSession) actions.push(`<button class="btn small" data-action="restart" data-number="${esc(item.number)}">Reiniciar</button>`);
    actions.push(`<button class="btn small danger" data-action="delete" data-number="${esc(item.number)}">Eliminar</button>`);

    return `<tr>
      <td>+${esc(item.number)}</td>
      <td>${pill(item.status, item.status)}</td>
      <td>${fmtDate(item.createdAt)}</td>
      <td>${fmtDate(item.lastConnectionAt)}</td>
      <td>${esc(item.lastError || '—')}</td>
      <td class="actions">${actions.join('')}</td>
    </tr>`;
  }).join('');
};

$('sb-refresh').addEventListener('click', () => loadView('subbots'));
$('sb-search').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') loadView('subbots');
});

$('sb-body').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const number = button.dataset.number;
  const action = button.dataset.action;

  if (action === 'delete') {
    return runAction(`/api/admin/subbots/${number}`, 'DELETE', `¿Eliminar el sub-bot +${number} y borrar su sesión de WhatsApp?`);
  }
  return runAction(`/api/admin/subbots/${number}/${action}`);
});

/* ------------------------------------------------------------ sessions */

const loadSessions = async () => {
  const data = await api('/api/admin/sessions');
  const body = $('sessions-body');

  if (!data.sessions.length) {
    body.innerHTML = '<tr><td colspan="6"><div class="empty">Todavía no hay sesiones registradas.</div></td></tr>';
    return;
  }

  body.innerHTML = data.sessions.map((item) => `<tr>
    <td>+${esc(item.number)}</td>
    <td>${pill(item.status, item.status)}</td>
    <td>${item.hasSession ? 'Sí' : 'No'}</td>
    <td>${item.connected ? 'Sí' : 'No'}</td>
    <td>${esc(item.lastError || '—')}</td>
    <td class="actions">
      <button class="btn small" data-session="reset" data-number="${esc(item.number)}">Re-vincular</button>
    </td>
  </tr>`).join('');
};

$('sessions-body').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-session]');
  if (!button) return;
  const number = button.dataset.number;
  runAction(
    `/api/admin/sessions/${number}/reset`,
    'POST',
    `¿Borrar la sesión guardada de +${number}? Deberá vincularse de nuevo desde el portal.`
  );
});

/* ------------------------------------------------------------ limits */

const fillForm = (form, values) => {
  for (const [key, value] of Object.entries(values)) {
    const field = form.elements.namedItem(key);
    if (!field) continue;
    if (field.type === 'checkbox') field.checked = Boolean(value);
    else field.value = value ?? '';
  }
};

const formValues = (form) => {
  const values = {};
  for (const field of form.elements) {
    if (!field.name) continue;
    values[field.name] = field.type === 'checkbox' ? field.checked : field.value;
  }
  return values;
};

const loadLimits = async () => {
  const data = await api('/api/admin/limits');
  fillForm($('limits-form'), data);
};

$('limits-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await api('/api/admin/limits', { method: 'PUT', body: formValues($('limits-form')) });
    $('limits-ok').classList.remove('hidden');
    setTimeout(() => $('limits-ok').classList.add('hidden'), 2500);
  } catch (error) {
    banner(error.message);
  }
});

/* ------------------------------------------------------------ resources */

const loadResources = async () => {
  const serverBox = $('akirax-server');
  const resourcesBox = $('akirax-resources');
  const permissionsBox = $('akirax-permissions');

  try {
    const data = await api('/api/admin/akirax/server');
    const { server, resources } = data;
    serverBox.innerHTML = [
      ['Nombre', server.name],
      ['Identificador', server.identifier],
      ['Estado', resources.state],
      ['Suspendido', server.suspended ? 'Sí' : 'No'],
      ['Instalando', server.installing ? 'Sí' : 'No']
    ].map(([label, value]) => `<div class="item"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('');

    resourcesBox.innerHTML = [
      ['Memoria', `${fmtBytes(resources.memoryBytes)} / ${resources.memoryLimitBytes ? fmtBytes(resources.memoryLimitBytes) : 'sin límite'}`],
      ['CPU', `${resources.cpuPercent}%`],
      ['Disco', fmtBytes(resources.diskBytes)],
      ['Red recibida', fmtBytes(resources.networkRxBytes)],
      ['Red enviada', fmtBytes(resources.networkTxBytes)],
      ['Encendido hace', fmtDuration(resources.uptimeMs)]
    ].map(([label, value]) => `<div class="item"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('');
  } catch (error) {
    serverBox.innerHTML = `<p class="muted">${esc(error.message)}</p>`;
    resourcesBox.innerHTML = '<p class="muted">Sin datos de consumo.</p>';
  }

  try {
    const data = await api('/api/admin/akirax/permissions');
    const entries = Object.entries(data.permissions || {});
    const allowed = entries.filter(([, value]) => value === true).map(([key]) => key);
    permissionsBox.innerHTML = allowed.length
      ? allowed.slice(0, 40).map((key) => `<div class="item"><span>${esc(key)}</span><strong>permitido</strong></div>`).join('')
      : '<p class="muted">La cuenta no informó permisos adicionales.</p>';
  } catch (error) {
    permissionsBox.innerHTML = `<p class="muted">${esc(error.message)}</p>`;
  }
};

for (const button of document.querySelectorAll('[data-power]')) {
  button.addEventListener('click', async () => {
    const signal = button.dataset.power;
    if (!window.confirm(`¿Enviar la acción "${signal}" al servidor de Akirax?`)) return;
    try {
      await api('/api/admin/akirax/power', { method: 'POST', body: { signal } });
      await loadResources();
    } catch (error) {
      banner(error.message);
    }
  });
}

$('load-logs').addEventListener('click', async () => {
  const target = $('akirax-logs');
  target.textContent = 'Conectando a la consola…';
  try {
    const data = await api('/api/admin/akirax/logs?lines=150');
    target.textContent = data.lines.length ? data.lines.join('\n') : 'La consola no devolvió líneas.';
  } catch (error) {
    target.textContent = error.message;
  }
});

/* ------------------------------------------------------------ settings */

const loadSettings = async () => {
  const data = await api('/api/admin/settings');
  fillForm($('settings-form'), data);
};

$('settings-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const values = formValues($('settings-form'));
  values.pairingTimeoutSeconds = Number(values.pairingTimeoutSeconds);
  values.startGapSeconds = Number(values.startGapSeconds);
  try {
    await api('/api/admin/settings', { method: 'PUT', body: values });
    $('settings-ok').classList.remove('hidden');
    setTimeout(() => $('settings-ok').classList.add('hidden'), 2500);
  } catch (error) {
    banner(error.message);
  }
});

/* ------------------------------------------------------------ logs */

const loadLogs = async () => {
  const [audit, errors] = await Promise.all([api('/api/admin/audit?limit=200'), api('/api/admin/errors?limit=50')]);

  $('audit-body').innerHTML = audit.entries.length
    ? audit.entries.map((entry) => `<tr>
        <td>${fmtDate(entry.at)}</td>
        <td>${esc(entry.actor)}</td>
        <td>${esc(entry.action)}</td>
        <td>${esc(entry.target || '—')}</td>
        <td>${esc(entry.detail || '—')}</td>
      </tr>`).join('')
    : '<tr><td colspan="5"><div class="empty">Sin operaciones registradas.</div></td></tr>';

  $('errors-list').innerHTML = errors.errors.length
    ? errors.errors.map((item) => `<div class="item"><span>+${esc(item.number)} · ${fmtDate(item.at)}</span><strong>${esc(item.error)}</strong></div>`).join('')
    : '<p class="muted">Sin errores recientes.</p>';
};

/* ------------------------------------------------------------ suggestions */

const loadSuggestions = async () => {
  const data = await api('/api/admin/suggestions');
  const { suggestions, unread } = data;

  $('suggestions-unread').textContent = unread
    ? `${unread} sugerencia(s) sin leer.`
    : 'Todo leído.';

  $('suggestions-body').innerHTML = suggestions.length
    ? suggestions.map((item) => `<tr>
        <td>${fmtDate(item.at)}</td>
        <td>+${esc(item.number)}</td>
        <td>${esc(item.message)}</td>
        <td>${item.read ? 'Leída' : '<strong>No leída</strong>'}</td>
      </tr>`).join('')
    : '<tr><td colspan="4"><div class="empty">Sin sugerencias todavía.</div></td></tr>';
};

$('mark-read').addEventListener('click', async () => {
  try {
    await api('/api/admin/suggestions/read', { method: 'POST', body: {} });
    await loadSuggestions();
  } catch (error) {
    banner(error.message);
  }
});

/* ------------------------------------------------------------ views */

const VIEWS = {
  overview: { title: 'Resumen', subtitle: 'Estado real del servidor y de las instancias.', load: loadOverview },
  subbots: { title: 'Sub-bots', subtitle: 'Todas las instancias registradas, con su estado actual.', load: loadSubbots },
  sessions: { title: 'Sesiones', subtitle: 'Estado de autenticación de WhatsApp de cada instancia.', load: loadSessions },
  limits: { title: 'Límites', subtitle: 'Los valores se aplican en el backend al crear e iniciar instancias.', load: loadLimits },
  resources: { title: 'Recursos', subtitle: 'Servidor y consumo según la API Client de Akirax.', load: loadResources },
  settings: { title: 'Configuración', subtitle: 'Ajustes generales del sistema de sub-bots.', load: loadSettings },
  logs: { title: 'Registros', subtitle: 'Historial administrativo y errores recientes.', load: loadLogs },
  suggestions: { title: 'Sugerencias', subtitle: 'Mensajes que envían los dueños de sub-bots desde el portal.', load: loadSuggestions }
};

const loadView = async (view) => {
  banner('');
  const config = VIEWS[view] || VIEWS.overview;
  $('view-title').textContent = config.title;
  $('view-subtitle').textContent = config.subtitle;
  for (const key of Object.keys(VIEWS)) $(`view-${key}`).classList.toggle('hidden', key !== view);
  for (const button of document.querySelectorAll('.nav-item')) {
    button.classList.toggle('active', button.dataset.view === view);
  }
  try {
    await config.load();
  } catch (error) {
    banner(error.message);
  }
};

for (const button of document.querySelectorAll('.nav-item')) {
  button.addEventListener('click', () => {
    state.view = button.dataset.view;
    loadView(state.view);
  });
}

$('refresh').addEventListener('click', () => loadView(state.view));

/* ------------------------------------------------------------ boot */

if (state.token) showApp();
else showLogin();
