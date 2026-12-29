import { createCallGuard } from './call-guard.js';
import { createMessageGate } from './message-gate.js';
import { createGroupEvents } from './group-events.js';
import { INSTANCE_MODE } from './utils.js';
import { estilizarContenido } from '../messaging/text.js';
import { conToqueTemporada, emojiTemporada } from './season.js';
import { prepareOutboundMedia } from '../media/outbound-media.js';
import { documentCaption } from '../media/local-document.js';
import { getSubBotSettings } from '../services/subbots.js';
import { getSettings as getGlobalSettings } from '../services/admin-store.js';
import { botNumberFor, buildButtonFallback, registerPendingOptions } from './button-fallback.js';
import { marcoVacio } from '../messaging/fakeQuoted.js';
import { sendPreviewLink } from '../messaging/preview-link.js';
import { ZenConfig } from '../../zen.config.js';

const PRESENCE_INTERVAL_MS = 30000;

const previewPorDefecto = (options) => {
  const primeraLinea = String(options.text ?? '').split('\n').find((linea) => linea.trim());
  const titulo = String(primeraLinea || ZenConfig.botName).replace(/[*_~`]/g, '').trim().slice(0, 60);
  return {
    url: ZenConfig.channelUrl,
    title: titulo || ZenConfig.botName,
    body: options.footer || `POWERED BY | ${ZenConfig.ownerName}`
  };
};

const marcoDeSocket = (jid, sock) => {
  const numero = botNumberFor(sock);
  return marcoVacio(jid, numero ? `${numero}@s.whatsapp.net` : '');
};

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

    
    
    let botonesActivos = true;
    try {
      const numero = sock.subbotNumber || sock?.user?.id;
      if (numero) botonesActivos = getSubBotSettings(numero).buttons !== 'off';
    } catch {}
    try {
      if (getGlobalSettings().buttons === 'off') botonesActivos = false;
    } catch {}

    const baseButtons = botonesActivos ? (Array.isArray(options.buttons) ? options.buttons : []) : [];
    const nativeButtons = botonesDesdeInteractivo({ buttons: baseButtons });

    const forzarMarco = options.frame === true;

    if (!forzarMarco && nativeButtons.length && rawSendInteractive) {
      try {
        
        
        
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

    const preview = options.preview || (options.image || options.previewThumbnail ? previewPorDefecto(options) : null);
    if (preview && !forzarMarco) {
      try {
        const enviado = await sendPreviewLink(sock, to, {
          text: fallback.text,
          url: preview.url,
          title: preview.title,
          body: preview.body,
          thumbnail: preview.thumbnail ?? options.image,
          quoted: options.quoted
        });
        registerPendingOptions(botNumberFor(sock), to, fallback.options);
        return enviado;
      } catch (error) {
        console.warn('[sendButtons] No pude enviar el preview link; sigo con texto:', error?.message || error);
      }
    }

    const marcoMetadatos = forzarMarco || (!botonesActivos && options.image && !options.quoted)
      ? marcoDeSocket(to, sock)
      : null;
    const soloTexto = marcoMetadatos ? { text: fallback.text, contextInfo: marcoMetadatos } : { text: fallback.text };

    let content = { ...soloTexto };
    if (options.image) {
      try {
        content = { image: await prepareOutboundMedia(options.image), caption: fallback.text, footer: options.footer };
        if (marcoMetadatos) content.contextInfo = marcoMetadatos;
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
      enviado = await sock.sendMessage(to, soloTexto, { quoted: options.quoted });
    }

    if (content.image && enviado?.status === 'unconfirmed') {
      console.warn('[sendButtons] WhatsApp no confirmó la imagen; va el texto numerado aparte.');
      await sock.sendMessage(to, soloTexto, { quoted: options.quoted }).catch(() => {});
    }

    registerPendingOptions(botNumberFor(sock), to, fallback.options);
    return enviado;
  };

  sock.sendPreviewLink = (to, options = {}) => sendPreviewLink(sock, to, options);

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
