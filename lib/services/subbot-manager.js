import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  startSubBot,
  pauseSubBot,
  deleteSubBot,
  hasSession,
  isRunning,
  isPaused,
  isSubBotOpen,
  countRunning,
  getLimit,
  listRunning,
  digits
} from './subbots.js';
import {
  getSettings,
  getLimits,
  getBot,
  upsertBot,
  removeBot,
  listBots,
  addAudit
} from './admin-store.js';
import { INSTANCE_MODE } from '../runtime/instance-mode.js';

// Administrador central de instancias: único punto que inicia, pausa,
// reanuda y elimina sub-bots, tanto desde WhatsApp como desde el portal y
// desde el panel. Evita duplicados con un registro de solicitudes en curso.

const BASE_DIR = path.resolve('ZenSessions', 'subbots');
const HOUR_MS = 60 * 60 * 1000;

const pending = new Map();
const codeHistory = new Map();

const cleanNumber = (value) => digits(value);

const sessionDirectories = () => {
  try {
    return fs.readdirSync(BASE_DIR, { withFileTypes: true })
      .filter((item) => item.isDirectory() && /^\d{8,15}$/.test(item.name))
      .map((item) => item.name);
  } catch {
    return [];
  }
};

const recent = (list) => list.filter((time) => Date.now() - time < HOUR_MS);

const statusOf = (number) => {
  if (pending.has(number)) return 'pairing';
  if (isRunning(number)) return isSubBotOpen(number) ? 'connected' : 'starting';
  if (isPaused(number)) return 'paused';
  if (hasSession(number)) return 'stored';
  return 'none';
};

const describe = (number) => {
  const meta = getBot(number) || {};
  return {
    number,
    status: statusOf(number),
    running: isRunning(number),
    connected: isRunning(number) && isSubBotOpen(number),
    paused: isPaused(number),
    hasSession: hasSession(number),
    createdAt: meta.createdAt || null,
    lastConnectionAt: meta.lastConnectionAt || null,
    lastCodeAt: meta.lastCodeAt || null,
    lastError: meta.lastError || null,
    lastErrorAt: meta.lastErrorAt || null,
    pausedAt: meta.pausedAt || null,
    source: meta.source || null
  };
};

export const getInstance = (rawNumber) => {
  const number = cleanNumber(rawNumber);
  if (!/^\d{8,15}$/.test(number)) return null;
  return describe(number);
};

export const getStatus = (rawNumber) => {
  const instance = getInstance(rawNumber);
  if (!instance) return null;
  return {
    number: instance.number,
    status: instance.status,
    hasSession: instance.hasSession,
    connected: instance.connected,
    lastConnectionAt: instance.lastConnectionAt,
    lastError: instance.status === 'none' ? null : instance.lastError
  };
};

export const listInstances = ({ q = '', status = '' } = {}) => {
  const numbers = new Set([...sessionDirectories(), ...listBots().map((bot) => bot.number), ...listRunning()]);
  let instances = [...numbers].filter(Boolean).map(describe);

  const term = String(q || '').replace(/\D/g, '');
  if (term) instances = instances.filter((item) => item.number.includes(term));
  if (status) instances = instances.filter((item) => item.status === status);

  return instances.sort((a, b) => (b.lastConnectionAt || b.createdAt || 0) - (a.lastConnectionAt || a.createdAt || 0));
};

export const requestPairing = async (rawNumber, { actor = 'portal', source = 'portal' } = {}) => {
  const number = cleanNumber(rawNumber);

  if (!/^\d{8,15}$/.test(number)) {
    return { ok: false, code: 'invalid_number', message: 'Ingresá el número con código de país, sin + ni espacios.' };
  }

  const settings = getSettings();
  const limits = getLimits();

  if (!settings.allowNewSubbots) {
    return { ok: false, code: 'disabled', message: 'La creación de nuevos sub-bots está desactivada por el momento.' };
  }

  // Un número = una instancia. Si ya está vinculado no se pide un código
  // nuevo: se informa el estado y, si estaba pausado, se reanuda.
  if (hasSession(number)) {
    const meta = getBot(number);
    upsertBot(number, { source, ...(meta?.createdAt ? {} : { createdAt: Date.now() }) });

    if (isRunning(number)) {
      return {
        ok: true,
        status: isSubBotOpen(number) ? 'connected' : 'starting',
        number,
        message: 'Este número ya tiene un sub-bot vinculado.'
      };
    }

    const started = startSubBot(number, {}, {
      instanceMode: source === 'portal' ? INSTANCE_MODE.MANAGED_SUBBOT : INSTANCE_MODE.STANDALONE,
      source
    });
    if (!started) {
      return { ok: false, code: 'unavailable', message: 'El servidor no tiene recursos disponibles para reanudar tu sub-bot.' };
    }
    addAudit({ actor, action: 'subbot.resume', target: number, detail: 'reanudado desde el portal' });
    return {
      ok: true,
      status: 'starting',
      number,
      message: 'Tu sub-bot estaba pausado: lo estamos reanudando con la sesión guardada.'
    };
  }

  if (pending.has(number)) return pending.get(number);

  const history = recent(codeHistory.get(number) || []);
  codeHistory.set(number, history);
  if (history.length >= limits.codesPerHour) {
    return { ok: false, code: 'rate_limited', message: 'Pediste demasiados códigos en la última hora. Probá más tarde.' };
  }

  const meta = getBot(number);
  const cooldownMs = limits.codeCooldownSeconds * 1000;
  if (meta?.lastCodeAt && Date.now() - meta.lastCodeAt < cooldownMs) {
    const wait = Math.ceil((cooldownMs - (Date.now() - meta.lastCodeAt)) / 1000);
    return { ok: false, code: 'cooldown', message: `Esperá ${wait} segundo(s) antes de pedir otro código.` };
  }

  if (countRunning() >= Math.min(getLimit(), limits.maxRunning)) {
    return { ok: false, code: 'capacity', message: 'El servidor alcanzó su límite de instancias activas. Probá más tarde.' };
  }

  const task = new Promise((resolve) => {
    let settled = false;
    let timer = null;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      pending.delete(number);
      resolve(result);
    };

    timer = setTimeout(() => {
      finish({
        ok: false,
        code: 'expired',
        status: 'expired',
        message: 'El código expiró sin vincularse. Solicitá uno nuevo.'
      });
    }, (settings.pairingTimeoutSeconds + 10) * 1000);
    timer.unref?.();

    const entry = startSubBot(number, {
      onCode: (formatted) => {
        codeHistory.set(number, [...recent(codeHistory.get(number) || []), Date.now()]);
        upsertBot(number, { lastCodeAt: Date.now(), lastError: null, source, createdAt: meta?.createdAt || Date.now() });
        addAudit({ actor, action: 'subbot.pairing-requested', target: number, detail: 'código entregado al portal' });
        finish({
          ok: true,
          status: 'code',
          number,
          code: formatted,
          expiresAt: Date.now() + settings.pairingTimeoutSeconds * 1000,
          message: 'Abrí WhatsApp > Dispositivos vinculados > Vincular con número de teléfono.'
        });
      },
      onOpen: () => {
        upsertBot(number, { lastConnectionAt: Date.now(), lastError: null, pausedAt: null, source });
        finish({ ok: true, status: 'connected', number, message: 'El sub-bot quedó vinculado y ya está en línea.' });
      },
      onExpire: () => finish({
        ok: false,
        code: 'expired',
        status: 'expired',
        message: 'El código expiró sin vincularse. Solicitá uno nuevo.'
      }),
      onClosed: (reason) => {
        upsertBot(number, { lastError: `sesión cerrada: ${reason}`, lastErrorAt: Date.now() });
        finish({
          ok: false,
          code: 'session_error',
          status: 'error',
          message: 'WhatsApp rechazó la vinculación. Solicitá un código nuevo.'
        });
      }
    }, {
      instanceMode: source === 'portal' ? INSTANCE_MODE.MANAGED_SUBBOT : INSTANCE_MODE.STANDALONE,
      source
    });

    if (!entry) {
      finish({
        ok: false,
        code: 'unavailable',
        status: 'unavailable',
        message: 'El servidor no tiene recursos para iniciar otra instancia. Probá más tarde.'
      });
      return;
    }

    upsertBot(number, { source, ...(meta?.createdAt ? {} : { createdAt: Date.now() }) });
  });

  pending.set(number, task);
  return task;
};

export const isPairingPending = (rawNumber) => pending.has(cleanNumber(rawNumber));

const requireInstance = (rawNumber) => {
  const number = cleanNumber(rawNumber);
  if (!/^\d{8,15}$/.test(number)) throw Object.assign(new Error('Número inválido.'), { code: 'invalid_number' });
  return number;
};

export const pauseInstance = async (rawNumber, actor = 'admin') => {
  const number = requireInstance(rawNumber);
  if (!isRunning(number) && !isPaused(number)) {
    return { ok: false, code: 'not_found', message: 'Ese sub-bot no está activo.' };
  }
  await pauseSubBot(number);
  upsertBot(number, { pausedAt: Date.now() });
  addAudit({ actor, action: 'subbot.pause', target: number });
  return { ok: true, instance: describe(number) };
};

export const resumeInstance = async (rawNumber, actor = 'admin') => {
  const number = requireInstance(rawNumber);
  if (!hasSession(number)) {
    return { ok: false, code: 'no_session', message: 'No hay una sesión guardada; hace falta vincular de nuevo.' };
  }
  if (isRunning(number)) return { ok: true, instance: describe(number) };
  if (countRunning() >= Math.min(getLimit(), getLimits().maxRunning)) {
    return { ok: false, code: 'capacity', message: 'Se alcanzó el límite de instancias activas.' };
  }
  const started = startSubBot(number, {});
  if (!started) {
    return { ok: false, code: 'unavailable', message: 'No se pudo iniciar la instancia (memoria o límite).' };
  }
  upsertBot(number, { pausedAt: null });
  addAudit({ actor, action: 'subbot.resume', target: number });
  return { ok: true, instance: describe(number) };
};

export const restartInstance = async (rawNumber, actor = 'admin') => {
  const number = requireInstance(rawNumber);
  if (isRunning(number)) await pauseSubBot(number);
  upsertBot(number, { pausedAt: null });
  const result = await resumeInstance(number, actor);
  if (result.ok) addAudit({ actor, action: 'subbot.restart', target: number });
  return result;
};

export const removeInstance = async (rawNumber, actor = 'admin') => {
  const number = requireInstance(rawNumber);
  await deleteSubBot(number);
  removeBot(number);
  addAudit({ actor, action: 'subbot.delete', target: number });
  return { ok: true };
};

// Borra la sesión de WhatsApp pero conserva la ficha: obliga a una nueva
// vinculación sin perder fechas ni historial administrativo.
export const resetSession = async (rawNumber, actor = 'admin') => {
  const number = requireInstance(rawNumber);
  await deleteSubBot(number);
  upsertBot(number, { lastError: null, lastErrorAt: null, pausedAt: null, lastCodeAt: null });
  addAudit({ actor, action: 'session.reset', target: number });
  return { ok: true, instance: describe(number) };
};

export const pauseAll = async (actor = 'admin') => {
  const numbers = listRunning();
  for (const number of numbers) await pauseSubBot(number).catch(() => {});
  addAudit({ actor, action: 'subbot.pause-all', detail: `${numbers.length} instancia(s)` });
  return { ok: true, paused: numbers.length };
};

export const systemStatus = () => {
  const instances = listInstances();
  const totalMemory = os.totalmem();
  const freeMemory = os.freemem();
  const usedPercent = Math.round(((totalMemory - freeMemory) / totalMemory) * 100);
  const limits = getLimits();

  return {
    uptimeSeconds: Math.round(process.uptime()),
    node: process.version,
    memory: {
      totalBytes: totalMemory,
      freeBytes: freeMemory,
      usedPercent,
      processRssBytes: process.memoryUsage().rss,
      alertPercent: limits.memoryAlertPercent,
      alert: usedPercent >= limits.memoryAlertPercent
    },
    cpu: {
      cores: os.cpus().length,
      loadAverage: os.loadavg().map((value) => Math.round(value * 100) / 100)
    },
    counts: {
      registered: instances.length,
      running: instances.filter((item) => item.running).length,
      connected: instances.filter((item) => item.connected).length,
      paused: instances.filter((item) => item.paused).length,
      pairing: instances.filter((item) => item.status === 'pairing').length,
      withErrors: instances.filter((item) => item.lastError).length
    },
    limits
  };
};

export const recentErrors = (limit = 20) =>
  listInstances()
    .filter((item) => item.lastError)
    .sort((a, b) => (b.lastErrorAt || 0) - (a.lastErrorAt || 0))
    .slice(0, limit)
    .map((item) => ({ number: item.number, error: item.lastError, at: item.lastErrorAt, status: item.status }));

export { listRunning, countRunning, getLimit };
