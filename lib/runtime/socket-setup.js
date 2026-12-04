import { createCallGuard } from './call-guard.js';
import { createMessageGate } from './message-gate.js';
import { createGroupEvents } from './group-events.js';
import { INSTANCE_MODE } from './instance-mode.js';
import { estilizarContenido } from '../messaging/text.js';
import { conToqueTemporada, emojiTemporada } from './season.js';
import { prepareOutboundMedia } from '../media/outbound-media.js';
import { botNumberFor, buildButtonFallback, registerPendingOptions } from './button-fallback.js';

const PRESENCE_INTERVAL_MS = 30000;

/**
 * Ajustes de ZenBot sobre el socket de Zyrix: modo de instancia (lo lee `.code`),
 * tipografía, emoji de temporada y el fallback numerado de los botones, porque
 * WhatsApp rechaza los botones nativos de cuentas que no son Business.
 */
const prepararSocket = (sock, instanceMode) => {
  if (sock.__zenbotPreparado) return sock;
  Object.defineProperty(sock, '__zenbotPreparado', { value: true });
  sock.zenbotInstanceMode = instanceMode;

  const rawSendMessage = sock.sendMessage.bind(sock);
  sock.sendMessage = (jid, content, options = {}) => rawSendMessage(
    jid,
    conToqueTemporada(estilizarContenido(content)),
    options
  );

  const rawSendReaction = sock.sendReaction.bind(sock);
  sock.sendReaction = (to, target, emoji = '') => rawSendReaction(
    to,
    target,
    emojiTemporada(emoji, target?.id)
  );

  sock.sendButtons = async (to, options = {}) => {
    const fallback = buildButtonFallback(options);
    if (!fallback) return null;

    let content = { text: fallback.text };
    if (options.image) {
      try {
        content = { image: await prepareOutboundMedia(options.image), caption: fallback.text };
      } catch {}
    }

    const enviado = await sock.sendMessage(to, content, { quoted: options.quoted });
    registerPendingOptions(botNumberFor(sock), to, fallback.options);
    return enviado;
  };

  return sock;
};

export const setupSocket = (sock, options = {}) => {
  prepararSocket(sock, options.instanceMode ?? INSTANCE_MODE.STANDALONE);

  const onCall = createCallGuard(sock);
  const onMessage = createMessageGate(sock, options);
  const groupEvents = createGroupEvents(sock);
  sock.on('call', onCall);
  sock.on('messages.upsert', onMessage);
  sock.on('group-participants.update', groupEvents.onParticipants);
  sock.on('groups.update', groupEvents.onUpdate);

  const presence = setInterval(() => {
    if (!sock.isOpen) return;
    Promise.resolve()
      .then(() => sock.sendPresenceUpdate('available'))
      .catch(() => {});
  }, PRESENCE_INTERVAL_MS);
  presence.unref?.();

  return () => {
    clearInterval(presence);
    sock.off('call', onCall);
    sock.off('messages.upsert', onMessage);
    sock.off('group-participants.update', groupEvents.onParticipants);
    sock.off('groups.update', groupEvents.onUpdate);
  };
};
