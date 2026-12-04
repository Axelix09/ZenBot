import { createCallGuard } from './call-guard.js';
import { createMessageGate } from './message-gate.js';
import { createGroupEvents } from './group-events.js';
import { INSTANCE_MODE } from './instance-mode.js';
import { estilizarContenido } from '../messaging/text.js';
import { conToqueTemporada, emojiTemporada } from './season.js';
import { prepareOutboundMedia } from '../media/outbound-media.js';
import { botNumberFor, buildButtonFallback, registerPendingOptions } from './button-fallback.js';

const PRESENCE_INTERVAL_MS = 30000;

/** Convierte los botones nativos de Zyrix al formato del fallback numerado. */
const botonesDesdeInteractivo = (options = {}) => {
  const botones = [];
  for (const boton of Array.isArray(options.buttons) ? options.buttons : []) {
    if (!boton) continue;
    if (boton.type) {
      botones.push(boton);
      continue;
    }
    const params = boton.params || {};
    const text = boton.text || params.display_text || 'Opción';
    if (boton.name === 'single_select') {
      botones.push({ type: 'single_select', title: params.title, sections: params.sections || [] });
    } else if (boton.name === 'cta_url') {
      botones.push({ type: 'cta_url', text, url: params.url || params.merchant_url });
    } else if (params.id || boton.id) {
      botones.push({ type: 'quick_reply', text, id: params.id || boton.id });
    }
  }
  return botones;
};

/**
 * Ajustes de ZenBot sobre el socket de Zyrix: modo de instancia (lo lee `.code`),
 * tipografía, emoji de temporada y el fallback numerado de los botones.
 *
 * Los botones nativos están apagados en todo el bot: WhatsApp rechaza los botones
 * de las cuentas que no son Business y el mensaje se pierde o llega vacío. Todo
 * menú sale como texto con la lista numerada y se responde con el número.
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
      } catch (error) {
        console.warn('[sendButtons] No pude preparar la imagen; va el texto solo:', error?.message || error);
      }
    }

    let enviado;
    try {
      enviado = await sock.sendMessage(to, content, { quoted: options.quoted });
    } catch (error) {
      // Si el medio no sale (subida a WhatsApp rechazada, sin conexión al CDN, etc.)
      // el menú igual tiene que llegar: reintento sin imagen para no perder las opciones.
      if (!content.image) throw error;
      console.warn('[sendButtons] La imagen no se pudo enviar; reintento sin imagen:', error?.message || error);
      enviado = await sock.sendMessage(to, { text: fallback.text }, { quoted: options.quoted });
    }

    // WhatsApp a veces traga la subida del medio pero nunca confirma el mensaje:
    // si no llegó el ack, el texto numerado va como segunda chance para no dejar al
    // usuario colgado.
    if (content.image && enviado?.status === 'unconfirmed') {
      console.warn('[sendButtons] WhatsApp no confirmó la imagen; va el texto numerado aparte.');
      await sock.sendMessage(to, { text: fallback.text }, { quoted: options.quoted }).catch(() => {});
    }

    registerPendingOptions(botNumberFor(sock), to, fallback.options);
    return enviado;
  };

  // Cualquier ruta nativa de botones/listas que use Zyrix también pasa a texto numerado.
  sock.sendInteractive = (to, options = {}) => sock.sendButtons(to, {
    ...options,
    text: options.text || options.description || '',
    buttons: botonesDesdeInteractivo(options)
  });

  sock.sendList = (to, options = {}) => sock.sendButtons(to, {
    ...options,
    text: options.text || options.description || '',
    buttons: [{
      type: 'single_select',
      title: options.buttonText || 'Ver opciones',
      sections: options.sections || []
    }]
  });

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
