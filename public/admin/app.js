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

const fmtAgo = (value) => {
  if (!value) return '—';
  const date = new Date(Number(value));
  if (Number.isNaN(date.getTime())) return '—';
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 45) return 'hace un momento';
  if (seconds < 3600) return `hace ${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) return `hace ${Math.floor(seconds / 3600)} h`;
  const days = Math.floor(seconds / 86400);
  if (days < 30) return `hace ${days}d`;
  return fmtDate(value);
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

/* ------------------------------------------------------------ toasts */

const toast = (message, tone = 'ok') => {
  const box = document.createElement('div');
  box.className = `toast ${tone}`;
  box.innerHTML = `<span class="t-dot"></span><span>${esc(message)}</span>`;
  $('toasts').append(box);
  setTimeout(() => box.remove(), tone === 'err' ? 6000 : 3200);
};

/* ------------------------------------------------------------ modal */

let modalResolve = null;

const confirmDialog = (title, text, confirmLabel = 'Confirmar') => {
  $('modal-title').textContent = title;
  $('modal-text').textContent = text;
  $('modal-confirm').textContent = confirmLabel;
  $('modal-overlay').classList.remove('hidden');
  $('modal-confirm').focus();
  return new Promise((resolve) => { modalResolve = resolve; });
};

const closeModal = (result) => {
  $('modal-overlay').classList.add('hidden');
  if (modalResolve) { modalResolve(result); modalResolve = null; }
};

$('modal-confirm').addEventListener('click', () => closeModal(true));
$('modal-cancel').addEventListener('click', () => closeModal(false));
$('modal-overlay').addEventListener('click', (event) => {
  if (event.target === event.currentTarget) closeModal(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !$('modal-overlay').classList.contains('hidden')) closeModal(false);
});

/* ------------------------------------------------------------ api */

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
    toast('Bienvenido de nuevo.');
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

setInterval(() => {
  if (state.token && !document.hidden) checkHealth();
}, 30000);

/* ------------------------------------------------------------ badge sugerencias */

const updateUnreadBadge = async () => {
  try {
    const data = await api('/api/admin/suggestions');
    const unread = Number(data.unread) || 0;
    const badge = $('badge-suggestions');
    badge.textContent = unread > 99 ? '99+' : String(unread);
    badge.classList.toggle('hidden', !unread);
  } catch {}
};

/* ------------------------------------------------------------ overview */

const statCard = (label, value, tone = '', goto = '') =>
  goto
    ? `<button type="button" class="stat ${tone}" data-goto="${goto}"><span>${esc(label)}</span><b>${esc(value)}</b></button>`
    : `<div class="stat ${tone}"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;

const loadOverview = async () => {
  const data = await api('/api/admin/overview');
  const { system, akirax: akiraxInfo, errors, audit } = data;
  const counts = system.counts;

  $('stat-cards').innerHTML = [
    statCard('Sub-bots registrados', counts.registered, '', 'subbots'),
    statCard('Activos', counts.running, 'tone-ok', 'subbots'),
    statCard('Conectados', counts.connected, 'tone-ok', 'sessions'),
    statCard('Pausados', counts.paused, counts.paused ? 'tone-warn' : '', 'subbots'),
    statCard('Memoria usada', `${system.memory.usedPercent}%`, system.memory.usedPercent >= 85 ? 'tone-bad' : ''),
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
  updateUnreadBadge();
};

$('stat-cards').addEventListener('click', (event) => {
  const card = event.target.closest('button[data-goto]');
  if (!card) return;
  state.view = card.dataset.goto;
  loadView(state.view);
});

/* ------------------------------------------------------------ acciones */

const ACTION_LABEL = {
  pause: 'Sub-bot pausado.',
  resume: 'Sub-bot reanudado.',
  restart: 'Reiniciando el sub-bot…',
  delete: 'Sub-bot eliminado.',
  reset: 'Sesión borrada.'
};

const withBusy = async (button, task) => {
  if (!button) return task();
  const original = button.innerHTML;
  button.disabled = true;
  button.innerHTML = '<span class="spin"></span>Un momento…';
  try {
    await task();
  } finally {
    button.disabled = false;
    button.innerHTML = original;
  }
};

const runAction = async (path, { method = 'POST', confirm, button, success } = {}) => {
  if (confirm) {
    const yes = await confirmDialog(confirm.title, confirm.text, confirm.label || 'Confirmar');
    if (!yes) return;
  }
  banner('');
  await withBusy(button, async () => {
    try {
      await api(path, { method });
      if (success !== false) toast(success || 'Listo.');
      await loadView(state.view);
    } catch (error) {
      banner(error.message);
      toast(error.message, 'err');
    }
  });
};

/* ------------------------------------------------------------ subbots */

let searchTimer = null;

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
      <td><span class="num">+${esc(item.number)}</span></td>
      <td>${pill(item.status, item.status)}</td>
      <td title="${fmtDate(item.createdAt)}">${fmtAgo(item.createdAt)}</td>
      <td title="${fmtDate(item.lastConnectionAt)}">${fmtAgo(item.lastConnectionAt)}</td>
      <td class="cell-error" title="${esc(item.lastError || '')}">${esc(item.lastError || '—')}</td>
      <td class="actions">${actions.join('')}</td>
    </tr>`;
  }).join('');
};

$('sb-status').addEventListener('change', () => loadView('subbots'));
$('sb-search').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadView('subbots'), 300);
});

$('sb-body').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const number = button.dataset.number;
  const action = button.dataset.action;

  const confirms = {
    delete: { title: 'Eliminar sub-bot', text: `¿Eliminar el sub-bot +${number} y borrar su sesión de WhatsApp? Esta acción no se puede deshacer.`, label: 'Eliminar' },
    restart: { title: 'Reiniciar sub-bot', text: `¿Reiniciar +${number}? El bot se desconecta unos segundos y vuelve a conectar solo.`, label: 'Reiniciar' },
    pause: { title: 'Pausar sub-bot', text: `¿Pausar +${number}? Deja de responder hasta que lo reanudes.`, label: 'Pausar' },
    resume: { title: 'Reanudar sub-bot', text: `¿Reanudar +${number}? Vuelve a responder de inmediato.`, label: 'Reanudar' }
  };

  if (action === 'delete') {
    return runAction(`/api/admin/subbots/${number}`, { method: 'DELETE', confirm: confirms.delete, button, success: 'Sub-bot eliminado.' });
  }
  return runAction(`/api/admin/subbots/${number}/${action}`, { confirm: confirms[action], button, success: ACTION_LABEL[action] });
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
    <td><span class="num">+${esc(item.number)}</span></td>
    <td>${pill(item.status, item.status)}</td>
    <td>${item.hasSession ? 'Sí' : 'No'}</td>
    <td>${item.connected ? 'Sí' : 'No'}</td>
    <td class="cell-error" title="${esc(item.lastError || '')}">${esc(item.lastError || '—')}</td>
    <td class="actions">
      <button class="btn small" data-session="reset" data-number="${esc(item.number)}">Re-vincular</button>
    </td>
  </tr>`).join('');
};

$('sessions-body').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-session]');
  if (!button) return;
  const number = button.dataset.number;
  runAction(`/api/admin/sessions/${number}/reset`, {
    button,
    confirm: { title: 'Borrar sesión', text: `¿Borrar la sesión guardada de +${number}? El dueño tendrá que vincularse de nuevo desde el portal.`, label: 'Borrar sesión' },
    success: 'Sesión borrada.'
  });
});

/* ------------------------------------------------------------ forms comunes */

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

/* ------------------------------------------------------------ limits */

const loadLimits = async () => {
  const data = await api('/api/admin/limits');
  fillForm($('limits-form'), data);
};

$('limits-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = event.submitter || $('limits-form').querySelector('button[type=submit]');
  await withBusy(button, async () => {
    try {
      await api('/api/admin/limits', { method: 'PUT', body: formValues($('limits-form')) });
      toast('Límites guardados.');
    } catch (error) {
      banner(error.message);
      toast(error.message, 'err');
    }
  });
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
  button.addEventListener('click', () => {
    const signal = button.dataset.power;
    const labels = { start: 'Iniciar', restart: 'Reiniciar', stop: 'Detener', kill: 'Forzar parada' };
    runAction('/api/admin/akirax/power', {
      method: 'POST',
      body: { signal },
      button,
      confirm: { title: labels[signal] || signal, text: `¿Enviar la acción "${signal}" al servidor de Akirax?`, label: labels[signal] || 'Confirmar' },
      success: `Acción "${signal}" enviada.`
    });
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
  const button = event.submitter || $('settings-form').querySelector('button[type=submit]');
  await withBusy(button, async () => {
    try {
      await api('/api/admin/settings', { method: 'PUT', body: values });
      toast('Configuración guardada.');
    } catch (error) {
      banner(error.message);
      toast(error.message, 'err');
    }
  });
});

/* ------------------------------------------------------------ logs */

const loadLogs = async () => {
  const [audit, errors] = await Promise.all([api('/api/admin/audit?limit=200'), api('/api/admin/errors?limit=50')]);

  $('audit-body').innerHTML = audit.entries.length
    ? audit.entries.map((entry) => `<tr>
        <td title="${esc(entry.detail || '')}">${fmtDate(entry.at)}</td>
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

  const box = $('suggestions-list');
  box.innerHTML = suggestions.length
    ? suggestions.map((item) => `<div class="suggestion${item.read ? '' : ' unread'}">
        <div class="suggestion-head">
          <span class="who">+${esc(item.number)}</span>
          <span class="when">${fmtDate(item.at)}</span>
          ${item.read ? '' : '<span class="tag-unread">Nueva</span>'}
        </div>
        <p>${esc(item.message)}</p>
        ${item.read ? '' : `<div class="suggestion-foot"><button class="btn ghost small" data-read="${esc(item.id)}">Marcar leída</button></div>`}
      </div>`).join('')
    : '<div class="empty">Sin sugerencias todavía.</div>';

  updateUnreadBadge();
};

$('mark-read').addEventListener('click', (event) => {
  const button = event.currentTarget;
  withBusy(button, async () => {
    try {
      await api('/api/admin/suggestions/read', { method: 'POST', body: {} });
      toast('Sugerencias marcadas como leídas.');
      await loadSuggestions();
    } catch (error) {
      toast(error.message, 'err');
    }
  });
});

$('suggestions-list').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-read]');
  if (!button) return;
  withBusy(button, async () => {
    try {
      await api('/api/admin/suggestions/read', { method: 'POST', body: { ids: [button.dataset.read] } });
      await loadSuggestions();
    } catch (error) {
      toast(error.message, 'err');
    }
  });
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

let refreshing = false;

const loadView = async (view) => {
  banner('');
  const config = VIEWS[view] || VIEWS.overview;
  $('view-title').textContent = config.title;
  $('view-subtitle').textContent = config.subtitle;
  for (const key of Object.keys(VIEWS)) $(`view-${key}`).classList.toggle('hidden', key !== view);
  for (const button of document.querySelectorAll('.nav-item')) {
    button.classList.toggle('active', button.dataset.view === view);
  }
  if (refreshing) return;
  refreshing = true;
  try {
    await config.load();
    $('updated-at').textContent = 'Actualizado ' + new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  } catch (error) {
    banner(error.message);
  } finally {
    refreshing = false;
  }
};

for (const button of document.querySelectorAll('.nav-item')) {
  button.addEventListener('click', () => {
    state.view = button.dataset.view;
    loadView(state.view);
    if (state.view === 'suggestions') updateUnreadBadge();
  });
}

$('refresh').addEventListener('click', () => loadView(state.view));

setInterval(() => {
  if (state.token && !document.hidden && state.view === 'overview') loadView('overview');
}, 20000);

/* ------------------------------------------------------------ boot */

if (state.token) showApp();
else showLogin();
