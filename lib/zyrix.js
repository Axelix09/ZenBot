import {
  createLauncher as zyrixCreateLauncher,
  makeSocket,
  clientProfiles,
  formatPairingCode,
  parsePhoneNumber,
  promptPhone
} from '@axel-dev09/zyrix';
import { setMainLauncher } from './runtime/main-socket.js';
import { INSTANCE_MODE } from './runtime/instance-mode.js';
import { estilizarContenido } from './messaging/text.js';
import { conToqueTemporada, emojiTemporada } from './runtime/season.js';
import { prepareOutboundMedia } from './media/outbound-media.js';
import { botNumberFor, buildButtonFallback, registerPendingOptions } from './runtime/button-fallback.js';

export { clientProfiles, formatPairingCode, parsePhoneNumber, promptPhone };

/**
 * Ajustes propios de ZenBot sobre un socket de Zyrix: tipografía, emoji de
 * temporada y el fallback numerado de los botones (WhatsApp rechaza los
 * botones nativos de cuentas que no son Business).
 */
export const augmentSocket = (sock, instanceMode = INSTANCE_MODE.STANDALONE) => {
  if (sock.__zenbotAugmented) return sock;
  Object.defineProperty(sock, '__zenbotAugmented', { value: true });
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

// Zyrix no conoce el modo de instancia de ZenBot: el launcher lo deja marcado en el socket.
const connectorFor = (instanceMode = INSTANCE_MODE.STANDALONE) => async (options) =>
  augmentSocket(await makeSocket(options), instanceMode);

export const createLauncher = (options = {}) => zyrixCreateLauncher({
  ...options,
  connector: connectorFor(options.instanceMode)
});

export const start = (options = {}) => {
  const launcher = createLauncher(options);
  setMainLauncher(launcher);
  return launcher.start();
};
