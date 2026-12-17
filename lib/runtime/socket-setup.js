import { createCallGuard } from './call-guard.js';
import { createMessageGate } from './message-gate.js';
import { createGroupEvents } from './group-events.js';
import { INSTANCE_MODE } from './instance-mode.js';
import { estilizarContenido } from '../messaging/text.js';
import { conToqueTemporada, emojiTemporada } from './season.js';
import { prepareOutboundMedia } from '../media/outbound-media.js';
import { documentCaption } from '../media/local-document.js';
import { getSubBotSettings } from './subbot-settings.js';
import { botNumberFor, buildButtonFallback, registerPendingOptions } from './button-fallback.js';

const PRESENCE_INTERVAL_MS = 30000;

const botonesNativosDesde = (options = {}) => {
  const botones = [];
  for (const boton of Array.isArray(options.buttons) ? options.buttons : []) {
    if (!boton || typeof boton !== 'object') continue;
    if (boton.type === 'single_select' && Array.isArray(boton.sections)) {
      const title = boton.title || 'Opciones';
      botones.push({ name: 'single_select', text: title, params: { title, sections: boton.sections } });
      continue;
    }
    if (boton.type === 'cta_url' && boton.url) {
      const text = boton.text || 'Abrir';
      botones.push({ name: 'cta_url', text, params: { display_text: text, url: boton.url, merchant_url: boton.url } });
      continue;
    }
    if (boton.id || boton.text || boton.displayText) {
      const text = boton.text || boton.displayText || 'Opción';
      botones.push({ name: 'quick_reply', text, params: { display_text: text, id: boton.id } });
    }
  }
  return botones;
};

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
 * Los botones nativos se intentan primero (interactive/nativeFlowMessage) y, si
 * WhatsApp los rechaza, se cae al texto numerado. El ajuste `buttons` de los
 * subbots ('on'/'off') controla si se intentan los botones nativos; si está en
 * 'off' se va directo al texto numerado.
 */

const prepararSocket = (sock, instanceMode) => {
  if (sock.__zenbotPreparado) return sock;
  Object.defineProperty(sock, '__zenbotPreparado', { value: true });
  sock.zenbotInstanceMode = instanceMode;

  const rawSendMessage = sock.sendMessage.bind(sock);
  const rawSendInteractive = typeof sock.sendButtons === 'function' ? sock.sendButtons.bind(sock) : null;
  const conCaptionDocumento = (content) => {
    if (!content || typeof content !== 'object' || !content.document) return content;
    const fileName = content.fileName || content.document?.fileName || 'documento';
    return {
      ...content,
      caption: documentCaption(fileName, content.caption ?? content.text)
    };
  };
  sock.sendMessage = (jid, content, options = {}) => rawSendMessage(
    jid,
    conToqueTemporada(estilizarContenido(conCaptionDocumento(content)), sock.__zenbotCurrentCategory, sock.__zenbotCurrentCommand),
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

    // Intentar enviar botones nativos (interactive) primero; si WhatsApp los rechaza,
    // se cae al texto numerado para no perder las opciones.
    let botonesActivos = true;
    try {
      const numero = sock.subbotNumber || sock?.user?.id;
      if (numero) botonesActivos = getSubBotSettings(numero).buttons !== 'off';
    } catch {}

    const baseButtons = botonesActivos ? (Array.isArray(options.buttons) ? options.buttons : []) : [];
    const nativeButtons = botonesDesdeInteractivo({ buttons: baseButtons });

    if (nativeButtons.length && rawSendInteractive) {
      try {
        // Zyrix ya arma el mensaje interactive/nativeFlow correcto (viewOnce + nodo biz)
        // y sube la imagen como cabecera; hay que usar su método nativo, no un
        // objeto interactiveMessage crudo que WhatsApp descarta.
        const nativeOptions = {
          text: options.text ? conToqueTemporada({ text: options.text }, sock.__zenbotCurrentCategory, sock.__zenbotCurrentCommand).text : fallback.text,
          buttons: nativeButtons
        };
        if (options.footer) nativeOptions.footer = options.footer;
        if (options.image) {
          try {
            nativeOptions.image = options.image;
          } catch {}
        }
        if (options.quoted) nativeOptions.quoted = options.quoted;
        if (options.messageParamsJson) nativeOptions.messageParamsJson = options.messageParamsJson;
        // Solo el nodo biz (sin nodo bot): Baileys integrado usa así y entrega en privado.
        nativeOptions.additionalNodes = [{
          tag: 'biz',
          attrs: {},
          content: [{
            tag: 'interactive',
            attrs: { type: 'native_flow', v: '1' },
            content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }]
          }]
        }];
        const enviado = await rawSendInteractive(to, nativeOptions);
        if (enviado?.status !== 'unconfirmed') {
          registerPendingOptions(botNumberFor(sock), to, fallback.options);
          return enviado;
        }
      } catch (error) {
        console.warn('[sendButtons] Botones nativos no disponibles; uso texto numerado:', error?.message || error);
      }
    }

    // Fallback a texto numerado (comportamiento anterior).

    let content = { text: fallback.text };
    if (options.image) {
      try {
        content = { image: await prepareOutboundMedia(options.image), caption: fallback.text, footer: options.footer };
      } catch (error) {
        console.warn('[sendButtons] No pude preparar la imagen; va el texto solo:', error?.message || error);
      }
    }

    let enviado;
    try {
      enviado = await sock.sendMessage(to, content, { quoted: options.quoted });
    } catch (error) {
      if (!content.image) throw error;
      console.warn('[sendButtons] La imagen no se pudo enviar; reintento sin imagen:', error?.message || error);
      enviado = await sock.sendMessage(to, { text: fallback.text }, { quoted: options.quoted });
    }

    if (content.image && enviado?.status === 'unconfirmed') {
      console.warn('[sendButtons] WhatsApp no confirmó la imagen; va el texto numerado aparte.');
      await sock.sendMessage(to, { text: fallback.text }, { quoted: options.quoted }).catch(() => {});
    }

    registerPendingOptions(botNumberFor(sock), to, fallback.options);
    return enviado;
  };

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
