import { ZenConfig } from '../../zen.config.js';
import { GroupModel } from '../database/adapter.js';
import { isMainConnected, liveMainNumber, mainIdentityJids } from './main-socket.js';
import { activeSubBotNumbers } from './subbot-registry.js';
import { getMessageCommandText } from '../messaging/command-input.js';
import { PRIMARY_COMMANDS, groupSpeaker } from './subbot-policy-decision.js';

const GROUP_CACHE_TTL_MS = 10_000;
const cacheBySocket = new WeakMap();
const groupVersions = new Map();

const PN_JID = /@(s\.whatsapp\.net|c\.us|hosted)(:|$)/i;

const digits = (value) => String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');
const mainNumber = () => digits(ZenConfig.botPhoneNumber) || liveMainNumber();

const zenPrefixes = () => (Array.isArray(ZenConfig.prefixes)
  ? ZenConfig.prefixes.filter((p) => typeof p === 'string' && p)
  : [ZenConfig.prefix]);

const normalizeJid = (value) => {
  const text = String(value || '').trim();
  if (!text) return '';
  const base = text.includes('@') ? text : `${text}@s.whatsapp.net`;
  return base.replace(/:\d+(?=@)/, '').toLowerCase();
};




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


export const isPrimaryControlMessage = (sock, msg) => {
  try {
    const body = getMessageCommandText(sock.parseMessage(msg));
    if (typeof body !== 'string' || !body) return false;
    const prefijo = zenPrefixes().find((p) => body.startsWith(p));
    if (!prefijo) return false;
    const command = body.trim().slice(prefijo.length).split(/\s+/)[0].toLowerCase();
    return PRIMARY_COMMANDS.includes(command);
  } catch {
    return false;
  }
};




const pickSubBot = (state, running) => {
  if (!running.length) return null;
  const inGroup = running.filter((numero) => state.numbers.has(numero));
  const pool = inGroup.length ? inGroup : running;
  return [...pool].sort((a, b) => Number(a) - Number(b))[0] || null;
};

export const electGroupSpeaker = async (sock, chat) => {
  if (!chat) return null;
  const state = await getGroupState(sock, chat);
  return pickSubBot(state, activeSubBotNumbers());
};

export const isMainInGroup = async (sock, chat) => {
  if (!chat) return false;
  const main = mainNumber();
  if (!main) return false;
  const state = await getGroupState(sock, chat);
  return state.numbers.has(main)
    || mainIdentityJids().some((jid) => state.jids.has(normalizeJid(jid)));
};

export const shouldIgnoreBotMessage = async (sock, chat, { allowMainVoice = false } = {}) => {
  if (!chat?.endsWith('@g.us')) return false;
  if (!sock?.isSubBot && allowMainVoice) return false;

  const state = await getGroupState(sock, chat);
  const main = mainNumber();
  const current = sock.isSubBot ? digits(sock.subbotNumber) : main;
  const running = activeSubBotNumbers();

  const speaker = groupSpeaker({
    primaryBot: state.primaryBot,
    main,
    mainOnline: Boolean(main) && isMainConnected(),
    mainInGroup: state.numbers.has(main)
      || mainIdentityJids().some((jid) => state.jids.has(normalizeJid(jid))),
    primaryRunning: Boolean(state.primaryBot) && running.includes(state.primaryBot),
    fallbackSubBot: state.primaryBot === main ? pickSubBot(state, running) : null
  });

  return speaker !== null && current !== speaker;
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
export { activeSubBotNumbers } from './subbot-registry.js';
