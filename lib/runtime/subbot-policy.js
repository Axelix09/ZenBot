import { ZenConfig } from '../../zen.config.js';
import { GroupModel } from '../database/adapter.js';
import { isMainConnected, liveMainNumber, mainIdentityJids } from './main-socket.js';
import { activeSubBotNumbers } from './subbot-registry.js';

const GROUP_CACHE_TTL_MS = 10_000;
const cacheBySocket = new WeakMap();
const groupVersions = new Map();

const PN_JID = /@(s\.whatsapp\.net|c\.us|hosted)(:|$)/i;

const digits = (value) => String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');
const mainNumber = () => digits(ZenConfig.botPhoneNumber) || liveMainNumber();

const normalizeJid = (value) => {
  const text = String(value || '').trim();
  if (!text) return '';
  const base = text.includes('@') ? text : `${text}@s.whatsapp.net`;
  return base.replace(/:\d+(?=@)/, '').toLowerCase();
};

// Un teléfono se reconoce por su JID (@s.whatsapp.net) o por el campo phoneNumber.
// Un LID (@lid) es otro identificador: no se toma como teléfono. Solo cuenta si
// el socket ya aprendió a qué teléfono corresponde.
const numberFromJid = (sock, value) => {
  if (!value) return '';
  const candidates = [value];
  try { candidates.push(...(sock?.getJidAliases?.(value) || [])); } catch {}
  try { candidates.push(sock?.resolveJid?.(value)); } catch {}
  for (const candidate of candidates) {
    const jid = normalizeJid(candidate);
    if (jid && PN_JID.test(jid)) {
      const numero = digits(jid);
      if (numero) return numero;
    }
  }
  return '';
};

const collectGroupIds = (sock, metadata) => {
  const numbers = new Set();
  const jids = new Set();
  for (const participant of metadata?.participants || []) {
    if (!participant) continue;
    const phone = digits(participant.phoneNumber);
    if (phone) numbers.add(phone);

    for (const raw of [participant.jid, participant.id, participant.lid, participant.phoneNumber].filter(Boolean)) {
      const jid = normalizeJid(raw);
      if (jid) jids.add(jid);
      const numero = numberFromJid(sock, raw);
      if (numero) numbers.add(numero);
      try {
        for (const alias of sock?.getJidAliases?.(raw) || []) {
          const aliasJid = normalizeJid(alias);
          if (aliasJid) jids.add(aliasJid);
        }
      } catch {}
    }
  }
  return { numbers, jids };
};

const getGroupState = async (sock, chat) => {
  let groupCache = cacheBySocket.get(sock);
  if (!groupCache) {
    groupCache = new Map();
    cacheBySocket.set(sock, groupCache);
  }

  const version = groupVersions.get(chat) || 0;
  const cached = groupCache.get(chat);
  if (cached && cached.expiresAt > Date.now() && cached.version === version) return cached;

  try {
    const [metadata, group] = await Promise.all([
      sock.groupMetadata(chat),
      GroupModel.findOne({ id: chat })
    ]);
    const { numbers, jids } = collectGroupIds(sock, metadata);
    const state = {
      numbers,
      jids,
      primaryBot: digits(group?.primaryBot) || null,
      version,
      expiresAt: Date.now() + GROUP_CACHE_TTL_MS
    };
    groupCache.set(chat, state);
    return state;
  } catch (error) {
    if (process.env.DEBUG) console.debug('[subbot-policy] No se pudo consultar el estado del grupo:', error?.message || error);
    return { numbers: new Set(), jids: new Set(), primaryBot: null, version, expiresAt: Date.now() + 1000 };
  }
};

// Solo un primario activo en el grupo calla a los demás bots.
// Sin primario asignado, o si el primario ya no está activo, todos responden.
// El bot principal no se desactiva solo por estar en el grupo, y siempre
// procesa el comando que cambia el primario (allowMainVoice).
export const shouldIgnoreBotMessage = async (sock, chat, { allowMainVoice = false } = {}) => {
  if (!chat?.endsWith('@g.us')) return false;
  if (!sock?.isSubBot && allowMainVoice) return false;

  const state = await getGroupState(sock, chat);
  if (!state.primaryBot) return false;

  const main = mainNumber();
  const current = sock.isSubBot ? digits(sock.subbotNumber) : main;

  // Un primario que ya no está encendido no puede responder: el grupo no queda mudo.
  if (state.primaryBot !== main && !activeSubBotNumbers().includes(state.primaryBot)) return false;

  if (state.primaryBot === main) {
    const mainOnline = Boolean(main) && isMainConnected();
    const mainInGroup = state.numbers.has(main)
      || mainIdentityJids().some((jid) => state.jids.has(normalizeJid(jid)));
    if (mainOnline && mainInGroup) return current !== main;
    return false;
  }

  return current !== state.primaryBot;
};

export const shouldSubBotIgnoreGroupMessage = shouldIgnoreBotMessage;

export const invalidateSubBotGroupPolicy = (sock, chat) => {
  if (!chat) return;
  groupVersions.set(chat, (groupVersions.get(chat) || 0) + 1);
  if (sock) cacheBySocket.get(sock)?.delete(chat);
};

export const invalidateAllSubBotGroupPolicies = (chat) => {
  if (!chat) return;
  groupVersions.set(chat, (groupVersions.get(chat) || 0) + 1);
};

export const normalizeBotNumber = digits;
export const configuredMainNumber = mainNumber;
export const activeSubBotNumbers = () => activeSubBotNumbers(();
