import { join } from 'node:path';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { ZenConfig } from '../../zen.config.js';
import { CURRENT_BOT_NUMBER, currentBotNumber, runWithBotBranding } from '../runtime/utils.js';
import { UserModel, GroupModel, SubBotModel } from '../database/adapter.js';
import { STATE_DIR, resolveDataDir } from '../database/db.js';
import { createLauncher } from '../baileys.js';
import { setupSocket } from '../runtime/socket-setup.js';
import { handleGroupEvent } from '../soul.js';
import { getSettings } from './admin-store.js';
import pino from 'pino';
import { clientProfiles } from '../baileys.js';
import { ZenCommand } from '../core/factory.js';
import { resolveSubBotInstanceMode } from '../runtime/utils.js';
import { getEngineName } from '../database/db.js';
import { getSubBotGroupPolicy } from '../database/db.js';
import { createGroupEvents } from '../runtime/group-events.js';
import { createMessageGate } from '../runtime/message-gate.js';
import { createCallGuard } from '../runtime/call-guard.js';
import { getSubBotSettings } from './subbot-settings.js';
import { loadCommands } from '../soul.js';

const SESSIONS_DIR = join(STATE_DIR, 'subbots');
const SUBBOT_POLICY_CACHE_MS = 30000;
const policyCache = new Map();
const running = new Map();
const lastPolicyCacheAt = new Map();
const watchers = new Map();
const subBotSettingsCache = new Map();

function normalizeNumber(value) {
  return String(value || '').replace(/\D/g, '');
}

function makeDefaultSettings(number) {
  return {
    number,
    prefix: '.',
    menuImage: '',
    currencies: {},
    channelName: '',
    channelUrl: '',
    newsletterJid: '',
    antiCall: true,
    fontStyle: 'fancy',
    commands: {},
    disabledCategories: [],
    disabledCmds: []
  };
}

function getSettingsCache(number) {
  const normalized = normalizeNumber(number);
  if (!subBotSettingsCache.has(normalized)) subBotSettingsCache.set(normalized, makeDefaultSettings(normalized));
  return subBotSettingsCache.get(normalized);
}

function setSettingsCache(number, settings) {
  subBotSettingsCache.set(normalizeNumber(number), settings || makeDefaultSettings(number));
}

function invalidateSettingsCache(number) {
  const normalized = normalizeNumber(number);
  subBotSettingsCache.delete(normalized);
}

export function getSubBotSettings(number) {
  const normalized = normalizeNumber(number);
  const cached = subBotSettingsCache.get(normalized);
  if (cached) return cached;
  const settings = getSettingsCache(normalized);
  setSettingsCache(normalized, settings);
  return settings;
}

export function updateSubBotSettings(number, patch) {
  const normalized = normalizeNumber(number);
  const current = getSubBotSettings(normalized);
  const next = { ...current, ...patch };
  setSettingsCache(normalized, next);
  return next;
}

export function invalidateSubBotGroupPolicy(sock, chatId) {
  const key = `${sock?.subbotNumber || 'main'}:${chatId}`;
  policyCache.delete(key);
  lastPolicyCacheAt.delete(key);
}

export async function getSubBotGroupPolicy(sock, chatId) {
  const key = `${sock?.subbotNumber || 'main'}:${chatId}`;
  const now = Date.now();
  const cachedAt = lastPolicyCacheAt.get(key) || 0;
  if (now - cachedAt < SUBBOT_POLICY_CACHE_MS && policyCache.has(key)) {
    return policyCache.get(key);
  }
  const policy = await getSubBotGroupPolicy(chatId, sock?.subbotNumber || null);
  policyCache.set(key, policy);
  lastPolicyCacheAt.set(key, now);
  return policy;
}

export const isSubBotAnticallEnabled = (number) => {
  if (!number) return true;
  return getSubBotSettings(number).antiCall !== false;
};

export const isSubBotCommandEnabled = (number, commandName) => {
  if (!number) return true;
  const settings = getSubBotSettings(number);
  const command = settings.commands?.[commandName];
  if (command === false) return false;
  if (command === true) return true;
  return true;
};

export const isSubBotCategoryEnabled = (number, categoryName) => {
  if (!number) return true;
  const settings = getSubBotSettings(number);
  return !settings.disabledCategories?.includes(String(categoryName || '').toLowerCase());
};

export const isMainOwner = (number) => {
  const normalized = normalizeNumber(number);
  if (!normalized) return false;
  const owners = (ZenConfig.ownerNumbers || []).map(normalizeNumber).filter(Boolean);
  return owners.includes(normalized);
};

export function requesterNumber(ctx) {
  const sender = ctx?.sender || ctx?.rawMsg?.key?.participant || ctx?.rawMsg?.key?.remoteJid || '';
  return normalizeNumber(sender);
}

export function digits(value) {
  return normalizeNumber(value);
}

export function mainNumber() {
  return normalizeNumber(ZenConfig.botPhoneNumber);
}

export const isRunning = (number) => running.has(normalizeNumber(number));
export const hasSession = (number) => existsSync(join(SESSIONS_DIR, normalizeNumber(number), 'creds.json')) || existsSync(join(SESSIONS_DIR, normalizeNumber(number), 'state.json'));
export const countRunning = () => running.size;
export const getLimit = () => ZenConfig.subbotLimit;

export const invalidateSubBotSettingsCache = (number) => invalidateSettingsCache(number);

export async function getSubBotGroupPolicyFromDb(chatId, subBotNumber) {
  return getSubBotGroupPolicy(chatId, subBotNumber);
}

export function startSubBot(number, hooks = {}, options = {}) {
  const normalized = normalizeNumber(number);
  if (!normalized || running.has(normalized)) return null;
  if (running.size >= ZenConfig.subbotLimit) return null;

  mkdirSync(join(SESSIONS_DIR, normalized), { recursive: true });

  const instanceMode = resolveSubBotInstanceMode({ instanceMode: options.instanceMode, source: options.source });
  const sock = createLauncher({
    session: join(SESSIONS_DIR, normalized),
    phoneNumber: normalized,
    signals: true,
    setup: (socket) => setupSocket(socket, { subBotNumber: normalized, instanceMode }),
    on: {
      open: () => {
        hooks.onOpen?.();
        runWithBotBranding(normalized, () => {
          try { loadCommands(); } catch (error) { console.error('[subbot] loadCommands:', error); }
        });
      },
      'pairing-code': (code, formatted) => hooks.onCode?.(formatted || code),
      status: (payload) => {
        if (payload?.state === 'reconnecting') hooks.onReconnect?.(payload);
      },
      issue: (payload) => hooks.onIssue?.(payload),
      fatal: (payload) => {
        hooks.onFatal?.(payload);
        stopSubBot(normalized);
      }
    },
    logger: pino({ level: 'silent' }),
    browser: clientProfiles.ubuntu('Chrome'),
    syncFullHistory: false,
    markOnlineOnConnect: false,
    queryTimeoutMs: 20000
  });

  running.set(normalized, { sock, launcher: sock, instanceMode });
  sock.isSubBot = true;
  sock.subbotNumber = normalized;
  sock.zenbotInstanceMode = instanceMode;
  sock.start().catch((error) => {
    console.error(`[subbot:${normalized}] Error al iniciar:`, error);
    running.delete(normalized);
  });
  return running.get(normalized);
}

export function stopSubBot(number) {
  const normalized = normalizeNumber(number);
  const entry = running.get(normalized);
  if (!entry) return false;
  try { entry.sock?.end?.(); } catch {}
  try { entry.launcher?.stop?.(); } catch {}
  running.delete(normalized);
  return true;
}

export async function autoStartSubBots() {
  if (!existsSync(SESSIONS_DIR)) return;
  for (const entry of readdirSync(SESSIONS_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^\d{8,15}$/.test(entry.name)) continue;
    if (!hasSession(entry.name)) continue;
    startSubBot(entry.name, {
      onOpen: () => console.log(`[subbot:${entry.name}] conectado`),
      onFatal: (payload) => console.error(`[subbot:${entry.name}] fatal:`, payload?.reason || payload)
    }, { instanceMode: INSTANCE_MODE.MANAGED_SUBBOT, source: 'portal' });
  }
}

export function getRunningSubBots() {
  return [...running.keys()];
}

export async function getSubBotGroupPolicyFromDb(chatId, subBotNumber) {
  return getSubBotGroupPolicy(chatId, subBotNumber);
}

export async function shouldSubBotIgnoreGroupMessage(sock, chatId, options = {}) {
  if (!sock?.isSubBot) return false;
  const policy = await getSubBotGroupPolicy(sock, chatId);
  if (!policy) return false;
  if (policy.mode === 'all') return false;
  if (policy.mode === 'primary') {
    if (options.allowMainVoice) return false;
    const primary = normalizeNumber(policy.primaryNumber);
    return primary !== '' && primary !== normalizeNumber(sock.subbotNumber);
  }
  return false;
}

export function isPrimaryControlMessage(sock, msg) {
  if (!sock?.isSubBot) return false;
  const text = String(msg?.message?.conversation || msg?.message?.extendedTextMessage?.text || '').trim();
  return /^\.(?:primary|setprimary|botprimary)\b/i.test(text);
}

export default { ZenCommand };
