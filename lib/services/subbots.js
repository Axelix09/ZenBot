import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import pino from 'pino';
import { createLauncher, clientProfiles } from '../baileys.js';
import { setupSocket } from '../runtime/socket-setup.js';
import { INSTANCE_MODE, resolveSubBotInstanceMode } from '../runtime/instance-mode.js';
import { registerSubBot, unregisterSubBot } from '../runtime/subbot-registry.js';
import { liveMainNumber } from '../runtime/main-socket.js';
import { ZenConfig } from '../../zen.config.js';
import { getSettings, getLimits, getBot, upsertBot } from './admin-store.js';

const BASE_DIR = path.resolve('ZenSessions', 'subbots');
const MIN_FREE_MEMORY_MB = 250;
const DEAD_REASONS = new Set(['loggedOut', 'badSession', 'forbidden', 'multideviceMismatch', 'invalid-phone', 'auth-error']);

const entries = new Map();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

fs.mkdirSync(BASE_DIR, { recursive: true });

export const digits = (value) => String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');
export const requesterNumber = (ctx) => {
  const sender = ctx?.sender;
  if (!sender) return '';
  const candidates = [sender];
  try { candidates.push(...(ctx.sock?.getJidAliases?.(sender) || [])); } catch {}
  try { candidates.push(ctx.sock?.resolveJid?.(sender)); } catch {}
  for (const candidate of candidates) {
    if (String(candidate || '').endsWith('@s.whatsapp.net')) return digits(candidate);
  }
  return '';
};
export const isMainOwner = (number) => ZenConfig.ownerNumbers.some((owner) => digits(owner) === number);
export const getLimit = () => Math.max(1, getLimits().maxSubbots);
export const getRunningLimit = () => Math.min(getLimit(), Math.max(1, getLimits().maxRunning));
export const mainNumber = () => digits(ZenConfig.botPhoneNumber) || liveMainNumber();
export const pendingPairingMs = () => Math.max(60, getSettings().pairingTimeoutSeconds) * 1000;
export const isSubBotOpen = (numero) => Boolean(entries.get(String(numero))?.sock?.isOpen);

const sessionNumbers = () => {
  try {
    return fs.readdirSync(BASE_DIR, { withFileTypes: true })
      .filter((item) => item.isDirectory() && /^\d{8,15}$/.test(item.name))
      .map((item) => item.name);
  } catch {
    return [];
  }
};

const readParent = (numero) => {
  try {
    const owner = digits(fs.readFileSync(path.join(sessionDir(numero), '.parent'), 'utf8').trim());
    return /^\d{8,15}$/.test(owner) && owner !== digits(numero) ? owner : null;
  } catch {
    return null;
  }
};

const writeParent = (numero, owner) => {
  const clean = digits(owner);
  if (!/^\d{8,15}$/.test(clean) || clean === digits(numero)) return;
  try {
    fs.mkdirSync(sessionDir(numero), { recursive: true });
    fs.writeFileSync(path.join(sessionDir(numero), '.parent'), clean);
  } catch {}
};

export const subBotParent = (numero) => readParent(numero);

export const listOwnedSubBots = (owner) => {
  const clean = digits(owner);
  if (!clean) return [];
  return sessionNumbers()
    .filter((numero) => numero !== clean && readParent(numero) === clean && (hasSession(numero) || isRunning(numero)))
    .map((numero) => ({ numero, running: isRunning(numero), paused: !isRunning(numero) && hasSession(numero) }));
};

export const ownsSubBot = (owner, numero) => Boolean(digits(owner)) && subBotParent(numero) === digits(owner);

export const canManageSubBot = (ctx, numero) => {
  const target = digits(numero);
  if (!target) return false;
  const sender = requesterNumber(ctx);
  if (isMainOwner(sender)) return true;
  const self = ctx.sock?.isSubBot ? digits(ctx.sock.subbotNumber) : '';
  if (!self || sender !== self) return false;
  return target === self || ownsSubBot(self, target);
};

export const listSubBotGroups = async (numero) => {
  const sock = entries.get(String(numero))?.sock;
  if (!sock?.isOpen || typeof sock.groupFetchAllParticipating !== 'function') return null;
  try {
    const groups = await sock.groupFetchAllParticipating();
    return Object.values(groups || {})
      .map((group) => ({
        id: digits(group.id),
        subject: String(group.subject || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 60) || 'Sin nombre',
        participants: Array.isArray(group.participants) ? group.participants.length : 0
      }))
      .sort((a, b) => a.subject.localeCompare(b.subject));
  } catch {
    return null;
  }
};

const sessionDir = (numero) => path.join(BASE_DIR, numero);
const pausedFile = (numero) => path.join(sessionDir(numero), '.paused');
const removeDir = (numero) => fs.rmSync(sessionDir(numero), { recursive: true, force: true });

const readCreds = (numero) => {
  try {
    const state = JSON.parse(fs.readFileSync(path.join(sessionDir(numero), 'state.json'), 'utf8'));
    if (state?.creds) return state.creds;
  } catch {}
  try {
    return JSON.parse(fs.readFileSync(path.join(sessionDir(numero), 'creds.json'), 'utf8'));
  } catch {
    return null;
  }
};

export const hasSession = (numero) => Boolean(readCreds(numero)?.registered);
export const isPaused = (numero) => fs.existsSync(pausedFile(numero));
export const isRunning = (numero) => entries.has(numero);
export const listRunning = () => [...entries.keys()];
export const countRunning = () => entries.size;

const hasEnoughMemory = () => (os.freemem() / (1024 * 1024)) >= MIN_FREE_MEMORY_MB;

const notify = (entry, name, ...args) => {
  Promise.resolve()
    .then(() => entry.hooks[name]?.(...args))
    .catch(() => {});
};

const clearPairingTimer = (entry) => {
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = null;
};

const sendWelcome = async (entry) => {
  try {
    const custom = getSettings().welcomeMessage;
    await entry.sock.sendMessage(`${entry.numero}@s.whatsapp.net`, {
      text: custom || `『 ✅ 』 *SUB-BOT ACTIVO*\n\n> ¡Tu sesión se inició bien! 🥳\n> Tu número ahora funciona como *${ZenConfig.botName}* 😎\n> Usá *${ZenConfig.prefix}menu* para ver los comandos 😉`
    });
  } catch {}
};

const expire = async (entry) => {
  if (entries.get(entry.numero) !== entry || !entry.fresh) return;
  entries.delete(entry.numero);
  unregisterSubBot(entry.numero);
  await entry.launcher.stop().catch(() => {});
  removeDir(entry.numero);
  notify(entry, 'onExpire');
};

const handleOpen = (entry) => {
  clearPairingTimer(entry);
  upsertBot(entry.numero, { lastConnectionAt: Date.now(), lastError: null, pausedAt: null });
  if (entry.fresh) {
    entry.fresh = false;
    console.log(`[subbots] Vinculado +${entry.numero} 😎`);
    sendWelcome(entry);
  }
  if (!entry.announced) {
    entry.announced = true;
    notify(entry, 'onOpen');
  }
};

const handleFatal = (entry, { reason }) => {
  clearPairingTimer(entry);
  if (entries.get(entry.numero) === entry) entries.delete(entry.numero);
  unregisterSubBot(entry.numero);

  if (DEAD_REASONS.has(reason) || !hasSession(entry.numero)) {
    removeDir(entry.numero);
    console.warn(`[subbots] Sesión eliminada +${entry.numero} (${reason})`);
    upsertBot(entry.numero, { lastError: `sesión cerrada: ${reason}`, lastErrorAt: Date.now() });
    notify(entry, 'onClosed', reason);
    return;
  }

  upsertBot(entry.numero, { lastError: `conexión detenida: ${reason}`, lastErrorAt: Date.now() });
  console.warn(`[subbots] +${entry.numero} detenido (${reason}); la sesión queda guardada`);
};

export const startSubBot = (numero, hooks = {}, options = {}) => {
  if (entries.has(numero)) return entries.get(numero);

  if (entries.size >= getRunningLimit()) {
    console.warn(`[subbots] Límite de ${getRunningLimit()} instancias alcanzado. Rechazando +${numero}`);
    return null;
  }

  if (!hasEnoughMemory()) {
    console.warn(`[subbots] Memoria RAM insuficiente para iniciar +${numero}`);
    return null;
  }

  const instanceMode = resolveSubBotInstanceMode({
    instanceMode: options.instanceMode,
    source: options.source ?? getBot(numero)?.source
  });
  const source = options.source ?? (instanceMode === INSTANCE_MODE.MANAGED_SUBBOT ? 'portal' : 'local');
  const fresh = !hasSession(numero);
  fs.mkdirSync(sessionDir(numero), { recursive: true });
  fs.rmSync(pausedFile(numero), { force: true });
  upsertBot(numero, { source });
  // El dueño se guarda solo en sesiones nuevas sin dueño previo.
  // Así nadie se queda con una sesión ya existente de otro número.
  if (options.parent && fresh && !readParent(numero)) writeParent(numero, options.parent);

  const entry = { numero, hooks, launcher: null, sock: null, timer: null, fresh, announced: false };

  entry.launcher = createLauncher({
    session: sessionDir(numero),
    phoneNumber: numero,
    signals: false,
    exit: false,
    printCode: false,
    autoReset: false,
    logger: pino({ level: 'silent' }),
    browser: clientProfiles.ubuntu('Chrome'),
    syncFullHistory: false,
    markOnlineOnConnect: false,
    queryTimeoutMs: 20000,
    setup: (sock) => {
      sock.isSubBot = true;
      sock.subbotNumber = numero;
      entry.sock = sock;
      return setupSocket(sock, { allowFromMe: true, instanceMode });
    },
    on: {
      'pairing-code': (code, formatted) => {
        if (!entry.timer) entry.timer = setTimeout(() => void expire(entry), pendingPairingMs());
        notify(entry, 'onCode', formatted);
      },
      open: () => handleOpen(entry),
      fatal: (info) => handleFatal(entry, info),
      issue: ({ type, name, code, error }) => {
        if (process.env.DEBUG) console.warn(`[subbots:${numero}:${type}] ${name || code || error?.message || ''}`);
      }
    }
  });

  entries.set(numero, entry);
  registerSubBot(numero);
  entry.launcher.start().catch(() => {});
  return entry;
};

export const pauseSubBot = async (numero) => {
  const entry = entries.get(numero);
  entries.delete(numero);
  unregisterSubBot(numero);
  if (fs.existsSync(sessionDir(numero))) fs.writeFileSync(pausedFile(numero), 'true');
  if (!entry) return;
  clearPairingTimer(entry);
  await entry.launcher.stop().catch(() => {});
};

export const pauseAllSubBots = async () => {
  const numeros = [...entries.keys()];
  for (const numero of numeros) await pauseSubBot(numero);
  return numeros.length;
};

export const deleteSubBot = async (numero) => {
  const entry = entries.get(numero);
  entries.delete(numero);
  unregisterSubBot(numero);
  if (entry) {
    clearPairingTimer(entry);
    await entry.launcher.logout().catch(() => {});
  }
  removeDir(numero);
};

export const autoStartSubBots = async () => {
  const settings = getSettings();
  const names = fs.readdirSync(BASE_DIR, { withFileTypes: true })
    .filter((item) => item.isDirectory() && /^\d{8,15}$/.test(item.name))
    .map((item) => item.name);

  for (const numero of names) {
    if (!hasSession(numero) && !isPaused(numero)) removeDir(numero);
  }

  if (!settings.autoStart) {
    console.log('[subbots] Inicio automático desactivado desde el panel; no se levantan instancias.');
    return;
  }

  const eligible = names.filter((numero) => hasSession(numero) && !isPaused(numero)).slice(0, getRunningLimit());
  if (!eligible.length) return;

  console.log(`[subbots] Iniciando ${eligible.length} sub-bot(s)... 😌`);
  for (const numero of eligible) {
    if (!hasEnoughMemory()) {
      console.warn('[subbots] Abortando inicio de subbots restantes por falta de memoria RAM.');
      break;
    }
    startSubBot(numero);
    await sleep(Math.max(0, settings.startGapSeconds) * 1000);
  }
};
