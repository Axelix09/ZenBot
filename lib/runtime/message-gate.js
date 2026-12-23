import { trackActivity, flushActivity } from '../database/db.js';
import { Soul } from '../../soul.js';
import { ZenConfig } from '../../zen.config.js';
import { shouldSubBotIgnoreGroupMessage } from './subbot-policy.js';
import { getSubBotSettings } from './subbot-settings.js';
import { getMessageCommandText, isPrefixedCommand } from '../messaging/command-input.js';
import { botNumberFor, hasPendingChoice } from './button-fallback.js';
import { recordarStickerDeMensaje } from '../media/audioSticker.js';

const MAX_MESSAGE_AGE_SECONDS = 120;
const PROCESSED_MESSAGE_TTL_MS = 10 * 60 * 1000;
const processedMessages = new Map();

const getMessageKey = (msg) => [
  msg.key.remoteJid || '',
  msg.key.participant || msg.key.participantAlt || '',
  msg.key.id || ''
].join(':');

const alreadyProcessed = (msg) => {
  const key = getMessageKey(msg);
  if (!key || key.endsWith('::')) return false;
  if (processedMessages.has(key)) return true;

  processedMessages.set(key, Date.now());
  const timer = setTimeout(() => processedMessages.delete(key), PROCESSED_MESSAGE_TTL_MS);
  timer.unref?.();
  return false;
};

const toNumber = (timestamp) => (typeof timestamp === 'object' && timestamp !== null ? Number(timestamp.toString()) : Number(timestamp));

const isStale = (msg) => {
  if (!msg.messageTimestamp) return false;
  return Math.floor(Date.now() / 1000) - toNumber(msg.messageTimestamp) > MAX_MESSAGE_AGE_SECONDS;
};

const zenPrefixes = () => (Array.isArray(ZenConfig.prefixes)
  ? ZenConfig.prefixes.filter((p) => typeof p === 'string' && p)
  : [ZenConfig.prefix]);

const isPrimaryControlMessage = (sock, msg) => {
  try {
    const parsed = sock.parseMessage(msg);
    const body = getMessageCommandText(parsed);
    const prefijo = zenPrefixes().find((p) => body.startsWith(p));
    if (!prefijo) return false;
    const command = body.trim().slice(prefijo.length).split(/\s+/)[0].toLowerCase();
    return ['setprimary', 'primary', 'primario'].includes(command);
  } catch {
    return false;
  }
};

const isCommandMessage = (sock, msg) => {
  try {
    const parsed = sock.parseMessage(msg);
    if (zenPrefixes().some((p) => isPrefixedCommand(parsed, p))) return true;
    const subPrefix = sock.subbotNumber ? getSubBotSettings(sock.subbotNumber).prefix : '';
    if (subPrefix && isPrefixedCommand(parsed, subPrefix)) return true;
    return hasPendingChoice(botNumberFor(sock), msg.key.remoteJid, parsed?.text);
  } catch {
    return false;
  }
};

export const createMessageGate = (sock, { allowFromMe = false } = {}) => async (event) => {
  const msg = event;
  if (!msg?.key) return;
  if (!msg.message) return;

  try {
    recordarStickerDeMensaje(msg.key.id, msg.message);
  } catch (error) {
    if (process.env.DEBUG) console.warn('[sticker-audio] No pude recordar el sticker:', error?.message || error);
  }
  if (msg.key.fromMe) {
    if (!allowFromMe && !ZenConfig.publicBotMode) return;
    if (sock.sentCache?.get(msg.key.id)) return;
  }

  const commandMessage = isCommandMessage(sock, msg);
  const primaryControl = commandMessage && isPrimaryControlMessage(sock, msg);

  if (alreadyProcessed(msg)) return;

  if (!commandMessage) {
    // Los juegos por texto suelto (Akinator, PPT, etc.) escuchan mensajes sin prefijo.
    if (!isStale(msg) && !(await shouldSubBotIgnoreGroupMessage(sock, msg.key.remoteJid))) {
      try {
        await Soul.handleListeners(sock, msg);
      } catch (error) {
        console.error('[handleListeners] Error:', error);
      }
    }
    void trackActivity(sock, msg).catch((error) => {
      console.error('[trackActivity] Error:', error);
    });
    return;
  }

  if (isStale(msg)) {
    if (process.env.DEBUG) console.log('[soul] Mensaje ignorado por antigüedad');
    return;
  }

  // El bot principal siempre procesa el comando que cambia el primario:
  // así el dueño puede mandar .setprimary reset aunque otro bot sea el primario.
  if (await shouldSubBotIgnoreGroupMessage(sock, msg.key.remoteJid, { allowMainVoice: primaryControl })) {
    if (process.env.DEBUG) console.log('[subbot-policy] Mensaje ignorado: el grupo tiene otro bot primario');
    return;
  }

  try {
    await sock.readMessages([msg.key]);
  } catch (error) {
    if (process.env.DEBUG) console.debug('[readMessages] Error:', error);
  }

  void trackActivity(sock, msg)
    .then(() => flushActivity())
    .catch((error) => console.error('[trackActivity] Error:', error));

  try {
    await Soul.handleMessage(sock, msg);
  } catch (error) {
    console.error('[handleMessage] Error:', error);
  }
};
