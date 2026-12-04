import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import readline from 'node:readline/promises';
import { EventEmitter } from 'node:events';
import { randomBytes } from 'node:crypto';
import qrcode from 'qrcode-terminal';
import { INSTANCE_MODE } from './runtime/instance-mode.js';
import { setMainLauncher } from './runtime/main-socket.js';
import { estilizar, estilizarContenido } from './messaging/text.js';
import { conToqueTemporada, emojiTemporada } from './runtime/season.js';
import { prepareOutboundMedia } from './media/outbound-media.js';
import { botNumberFor, buildButtonFallback, buttonsEnabled, registerPendingOptions } from './runtime/button-fallback.js';
import {
  Browsers,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  generateMessageIDV2,
  generateWAMessageFromContent,
  getContentType,
  jidNormalizedUser,
  makeWASocket,
  normalizeMessageContent,
  prepareWAMessageMedia,
  useMultiFileAuthState,
  WAMessageStatus
} from 'baileys';

const PN_SUFFIX = '@s.whatsapp.net';
const SENT_CACHE_MAX = 1000;
const CONTACT_CACHE_MAX = 5000;
const BUSINESS_PLATFORMS = new Set(['smbi', 'smba']);

const digitsOf = (value) => String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');

const isPn = (jid) => typeof jid === 'string' && jid.endsWith(PN_SUFFIX);

const toPn = (value) => {
  const digits = digitsOf(value);
  return digits ? `${digits}${PN_SUFFIX}` : null;
};

const pnFrom = (value) => {
  const text = String(value || '');
  if (!text) return null;
  if (text.includes('@') && !isPn(text)) return null;
  return toPn(text);
};

export const normalizeJidSafe = (value) => {
  if (!value) return value;
  try {
    return jidNormalizedUser(value);
  } catch {
    return value;
  }
};

const userOf = (jid) => String(jid || '').split('@')[0].split(':')[0];

const KINDS = [
  ['conversation', 'text'],
  ['extendedTextMessage', 'text'],
  ['imageMessage', 'image'],
  ['videoMessage', 'video'],
  ['ptvMessage', 'video'],
  ['audioMessage', 'audio'],
  ['documentMessage', 'document'],
  ['documentWithCaptionMessage', 'document'],
  ['stickerMessage', 'sticker'],
  ['stickerPackMessage', 'stickerPack'],
  ['locationMessage', 'location'],
  ['liveLocationMessage', 'liveLocation'],
  ['contactMessage', 'contact'],
  ['contactsArrayMessage', 'contacts'],
  ['pollCreationMessage', 'poll'],
  ['pollCreationMessageV2', 'poll'],
  ['pollCreationMessageV3', 'poll'],
  ['pollUpdateMessage', 'pollUpdate'],
  ['reactionMessage', 'reaction'],
  ['buttonsResponseMessage', 'buttonResponse'],
  ['listResponseMessage', 'listResponse'],
  ['templateButtonReplyMessage', 'templateReply'],
  ['interactiveResponseMessage', 'interactiveResponse'],
  ['groupInviteMessage', 'groupInvite'],
  ['protocolMessage', 'protocol']
];

const MEDIA_FIELDS = {
  image: 'imageMessage',
  video: 'videoMessage',
  ptv: 'ptvMessage',
  audio: 'audioMessage',
  document: 'documentMessage',
  sticker: 'stickerMessage'
};

const MEDIA_TYPES = new Set(['image', 'video', 'audio', 'document', 'sticker']);

const toNumber = (value) => (value && typeof value === 'object' && typeof value.toNumber === 'function'
  ? value.toNumber()
  : Number(value || 0));

export const contextInfoOf = (message) => {
  const body = normalizeMessageContent(message) || {};
  for (const value of Object.values(body)) {
    if (value && typeof value === 'object' && value.contextInfo) return value.contextInfo;
  }
  return undefined;
};

const parseNativeFlowId = (paramsJson) => {
  try {
    const parsed = JSON.parse(paramsJson || '{}');
    return parsed.id || parsed.selectedId || parsed.selectedRowId;
  } catch {
    return undefined;
  }
};

export const extractText = (body) => {
  if (!body) return '';
  if (typeof body.conversation === 'string') return body.conversation;

  for (const key of ['extendedTextMessage', 'imageMessage', 'videoMessage', 'documentMessage']) {
    const caption = body[key]?.text ?? body[key]?.caption;
    if (typeof caption === 'string') return caption;
  }

  return (
    body.ptvMessage?.caption
    || body.audioMessage?.caption
    || body.buttonsResponseMessage?.selectedDisplayText
    || body.listResponseMessage?.title
    || body.templateButtonReplyMessage?.selectedDisplayText
    || body.interactiveResponseMessage?.body?.text
    || body.pollCreationMessage?.name
    || body.reactionMessage?.text
    || body.stickerPackMessage?.caption
    || ''
  );
};

export const extractInteractiveId = (body) => (
  body?.buttonsResponseMessage?.selectedButtonId
  || body?.listResponseMessage?.singleSelectReply?.selectedRowId
  || body?.templateButtonReplyMessage?.selectedId
  || parseNativeFlowId(body?.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson)
  || undefined
);

export const parseMessage = (event, { self, aliases = [] } = {}) => {
  if (!event?.key || !event.message) {
    throw new TypeError('parseMessage requiere un evento de messages.upsert');
  }

  const { key } = event;
  const body = normalizeMessageContent(event.message) || {};
  const found = KINDS.find(([field]) => body[field] != null);
  const field = found?.[0];
  const type = found?.[1] || 'unknown';
  const payload = field ? body[field] : undefined;
  const isGroup = String(key.remoteJid || '').endsWith('@g.us');
  const context = payload && typeof payload === 'object' ? payload.contextInfo : undefined;

  const selfUsers = new Set();
  for (const value of [self, ...aliases]) {
    const user = userOf(normalizeJidSafe(value));
    if (user) selfUsers.add(user);
  }
  const isSelf = (jid) => Boolean(jid) && selfUsers.has(userOf(normalizeJidSafe(jid)));

  const sender = key.fromMe
    ? normalizeJidSafe(self)
    : normalizeJidSafe(isGroup ? key.participant : key.remoteJid);
  const senderAlt = key.fromMe
    ? normalizeJidSafe(aliases[0])
    : normalizeJidSafe(isGroup ? key.participantAlt : key.remoteJidAlt);

  let quoted = null;
  if (context?.stanzaId && context?.quotedMessage) {
    quoted = {
      key: {
        id: context.stanzaId,
        remoteJid: key.remoteJid,
        remoteJidAlt: key.remoteJidAlt,
        participant: context.participant,
        participantAlt: context.participantAlt,
        fromMe: isSelf(context.participant) || isSelf(context.participantAlt)
      },
      message: normalizeMessageContent(context.quotedMessage) || context.quotedMessage,
      sender: normalizeJidSafe(context.participant || context.participantAlt || (isGroup ? undefined : key.remoteJid))
    };
  }

  let media = null;
  if (MEDIA_TYPES.has(type) && payload) {
    media = {
      type,
      mimetype: payload.mimetype,
      fileName: payload.fileName,
      fileLength: toNumber(payload.fileLength),
      seconds: payload.seconds,
      width: payload.width,
      height: payload.height,
      caption: payload.caption,
      ptt: Boolean(payload.ptt),
      gif: Boolean(payload.gifPlayback)
    };
  }

  return {
    id: key.id,
    chat: key.remoteJid,
    sender,
    senderAlt,
    fromMe: Boolean(key.fromMe),
    isGroup,
    pushName: event.pushName,
    timestamp: toNumber(event.messageTimestamp),
    offline: Boolean(event.offline),
    type,
    text: extractText(body),
    buttonId: extractInteractiveId(body),
    mentions: context?.mentionedJid || [],
    quoted,
    media,
    isForwarded: Boolean(context?.isForwarded),
    expiration: context?.expiration || undefined,
    viewOnce: Boolean(
      event.message.viewOnceMessage
      || event.message.viewOnceMessageV2
      || event.message.viewOnceMessageV2Extension
      || payload?.viewOnce
    ),
    key,
    message: body,
    contentType: getContentType(body) || undefined
  };
};

const buildButton = (button = {}) => {
  const text = button.text || button.displayText || button.title || '';
  const id = button.id || button.buttonId || '';

  switch (button.type) {
    case 'cta_url':
      return {
        name: 'cta_url',
        buttonParamsJson: JSON.stringify({ display_text: text, url: button.url || '' })
      };
    case 'cta_copy':
      return {
        name: 'cta_copy',
        buttonParamsJson: JSON.stringify({
          display_text: text,
          id: button.id || 'copy_code',
          copy_code: button.copyText || text
        })
      };
    case 'cta_call':
      return {
        name: 'cta_call',
        buttonParamsJson: JSON.stringify({ display_text: text, id: button.phoneNumber || id })
      };
    case 'single_select':
      return {
        name: 'single_select',
        buttonParamsJson: JSON.stringify({
          title: button.title || 'Ver opciones',
          sections: button.sections || []
        })
      };
    case 'inapp_signup':
      return {
        name: 'inapp_signup',
        buttonParamsJson: JSON.stringify({ display_text: text })
      };
    case 'quick_reply':
    case undefined:
    case null:
    case '':
      return {
        name: 'quick_reply',
        buttonParamsJson: JSON.stringify({ display_text: text, id })
      };
    default:
      throw new TypeError(`Tipo de botón no soportado: ${button.type}`);
  }
};

const interactiveNodes = (to) => {
  const biz = {
    tag: 'biz',
    attrs: {
      actual_actors: '2',
      host_storage: '2',
      privacy_mode_ts: String(Math.floor(Date.now() / 1000))
    },
    content: [
      {
        tag: 'interactive',
        attrs: { type: 'native_flow', v: '1' },
        content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }]
      },
      {
        tag: 'quality_control',
        attrs: { decision_id: randomBytes(20).toString('hex'), source_type: 'third_party' },
        content: [{ tag: 'decision_source', attrs: { value: 'df' } }]
      }
    ]
  };
  return [
    { tag: 'biz', attrs: {}, content: [{ tag: 'interactive', attrs: { type: 'native_flow', v: '1' } }] },
    biz
  ];
};

const EVENT_PASSTHROUGH = [
  'messages.update',
  'messages.delete',
  'message-receipt.update',
  'contacts.set',
  'chats.upsert',
  'chats.update',
  'presence.update',
  'call',
  'creds.update'
];

export const augmentSocket = (sock) => {
  const identities = new Map();
  const contacts = new Map();
  const sentCache = new Map();
  const state = { isOpen: false };

  sock.sentCache = sentCache;

  Object.defineProperty(sock, 'isOpen', {
    configurable: true,
    enumerable: true,
    get: () => state.isOpen
  });

  const rememberSent = (id, chat) => {
    if (!id) return;
    sentCache.delete(id);
    sentCache.set(id, { chat });
    while (sentCache.size > SENT_CACHE_MAX) sentCache.delete(sentCache.keys().next().value);
  };

  const learnIdentity = (first, second) => {
    const a = normalizeJidSafe(first);
    const b = normalizeJidSafe(second);
    if (!a || !b || a === b) return;
    if (!identities.has(a)) identities.set(a, b);
    if (!identities.has(b)) identities.set(b, a);
  };

  const rememberContact = (contact) => {
    if (!contact) return;
    const pn = contact.phoneNumber ? toPn(contact.phoneNumber) : pnFrom(contact.id);
    learnIdentity(contact.id, contact.lid);
    learnIdentity(contact.id, pn);

    const patch = {
      name: contact.name || contact.verifiedName || undefined,
      shortName: contact.notify || undefined,
      notify: contact.notify || undefined
    };
    if (!patch.name && !patch.shortName && !patch.notify) return;

    for (const candidate of [contact.id, contact.lid, pn].filter(Boolean)) {
      const jid = normalizeJidSafe(candidate);
      const previous = contacts.get(jid) || {};
      contacts.delete(jid);
      contacts.set(jid, {
        id: normalizeJidSafe(contact.id),
        name: patch.name || previous.name,
        shortName: patch.shortName || previous.shortName,
        notify: patch.notify || previous.notify
      });
    }
    while (contacts.size > CONTACT_CACHE_MAX) contacts.delete(contacts.keys().next().value);
  };

  const learnContacts = (list) => {
    for (const contact of Array.isArray(list) ? list : [list]) rememberContact(contact);
  };

  const learnParticipants = (participants) => {
    for (const participant of Array.isArray(participants) ? participants : []) {
      if (!participant) continue;
      learnIdentity(participant.id, participant.lid);
      if (participant.phoneNumber) learnIdentity(participant.id, toPn(participant.phoneNumber));
    }
  };

  const learnFromMessage = (msg) => {
    const key = msg?.key;
    if (!key) return;
    learnIdentity(key.remoteJid, key.remoteJidAlt);
    learnIdentity(key.participant, key.participantAlt);
    const context = contextInfoOf(msg.message);
    if (context) learnIdentity(context.participant, context.participantAlt);
  };

  sock.resolveJid = (value) => {
    const normalized = normalizeJidSafe(value);
    if (!normalized || isPn(normalized)) return normalized;
    const alternate = identities.get(normalized);
    return alternate && isPn(alternate) ? alternate : normalized;
  };

  sock.getJidAliases = (value) => {
    const normalized = normalizeJidSafe(value);
    if (!normalized) return [];
    const alternate = identities.get(normalized);
    return alternate && alternate !== normalized ? [normalized, alternate] : [normalized];
  };

  sock.parseMessage = (event) => parseMessage(event, {
    self: sock.user?.id,
    aliases: [sock.user?.lid, sock.user?.id].filter(Boolean)
  });

  sock.contactQuery = (jid) => {
    const aliases = sock.getJidAliases(jid);
    let merged;
    for (const alias of aliases) {
      const contact = contacts.get(alias);
      if (contact) merged = { ...contact, ...merged };
    }
    const name = merged?.name || merged?.notify;
    const shortName = merged?.shortName || merged?.notify;
    if (!name && !shortName) return undefined;
    return { id: aliases[0], name, shortName, notify: merged.notify };
  };

  sock.downloadMedia = async (payload, type) => {
    if (!payload) throw new TypeError('downloadMedia requiere un mensaje con medios');

    let message;
    if (payload.message) {
      message = normalizeMessageContent(payload.message) || {};
    } else {
      let kind = type ? String(type).replace(/Message$/i, '').toLowerCase() : undefined;
      if (!kind) {
        const detected = getContentType(payload);
        if (detected) kind = detected.replace(/Message$/i, '').toLowerCase();
      }
      const field = MEDIA_FIELDS[kind]
        || `${kind ? kind.replace(/^./, (c) => c.toUpperCase()) : 'image'}Message`;
      message = payload[field] ? payload : { [field]: payload };
    }

    const body = normalizeMessageContent(message) || {};
    if (!getContentType(body)) throw new Error('El mensaje no contiene medios descargables');

    return downloadMediaMessage(
      {
        key: {
          remoteJid: '0@s.whatsapp.net',
          fromMe: false,
          id: `download-${Date.now()}`
        },
        message: body
      },
      'buffer',
      {},
      { logger: sock.logger, reuploadRequest: sock.updateMediaMessage }
    );
  };

  sock.isGroupAdmin = async (group, user) => {
    const metadata = await sock.groupMetadata(group).catch(() => null);
    if (!metadata?.participants?.length) return false;
    const wanted = new Set(sock.getJidAliases(user).map((jid) => normalizeJidSafe(jid)));
    const phone = pnFrom(user);
    if (phone) wanted.add(phone);
    return metadata.participants.some((participant) => {
      if (!participant?.admin) return false;
      const candidates = [
        participant.id,
        participant.lid,
        participant.jid,
        participant.phoneNumber ? toPn(participant.phoneNumber) : null
      ];
      return candidates.filter(Boolean).some((candidate) => wanted.has(normalizeJidSafe(candidate)));
    });
  };

  sock.getGroupAdmins = async (group) => {
    const metadata = await sock.groupMetadata(group);
    return (metadata?.participants || []).filter((participant) => participant.admin);
  };

  sock.sendReaction = (to, target, emoji = '') => sock.sendMessage(to, {
    react: { text: emojiTemporada(emoji, target?.id), key: target }
  });

  const vigilarRechazo = (messageId, alRechazar) => {
    if (!messageId) return;
    let hecho = false;
    const terminar = () => {
      hecho = true;
      clearTimeout(temporizador);
      sock.ev.off('messages.update', alActualizar);
    };
    const alActualizar = (actualizaciones) => {
      if (hecho) return;
      const fallo = (actualizaciones || []).find((item) => item?.key?.id === messageId
        && item.update?.status === WAMessageStatus.ERROR);
      if (!fallo) return;
      terminar();
      void alRechazar();
    };
    const temporizador = setTimeout(terminar, 12000);
    temporizador.unref?.();
    sock.ev.on('messages.update', alActualizar);
  };

  let businessDetectado;
  let plataformaLogeada = false;
  const isBusinessAccount = () => {
    if (!businessDetectado) {
      businessDetectado = (async () => {
        const plataforma = String(sock.authState?.creds?.platform || '').toLowerCase();
        if (!plataformaLogeada) {
          plataformaLogeada = true;
          console.log('[botones] plataforma de la sesión:', plataforma || 'desconocida');
        }
        if (plataforma) return BUSINESS_PLATFORMS.has(plataforma);
        try {
          const propio = sock.user?.id;
          if (!propio) return false;
          const perfil = await Promise.race([
            sock.getBusinessProfile(propio),
            new Promise((resolve) => setTimeout(() => resolve(null), 5000))
          ]);
          return Boolean(perfil && (perfil.description || perfil.category || perfil.business_hours || perfil.website));
        } catch {
          return false;
        }
      })().catch(() => false);
    }
    return businessDetectado;
  };

  sock.sendButtons = async (to, options = {}) => {
    const { text = '', footer, image, buttons = [], quoted, messageParamsJson, additionalNodes, externalAdReply } = options;

    const enviarComoTexto = async () => {
      const fallback = buildButtonFallback(options);
      if (!fallback) return null;
      if (externalAdReply) {
        const contextInfo = {
          mentionedJid: [],
          forwardingScore: 9999999,
          isForwarded: true
        };
        if (quoted?.key?.id && quoted?.message) {
          contextInfo.stanzaId = quoted.key.id;
          contextInfo.participant = quoted.key.participant || quoted.key.remoteJid;
          contextInfo.quotedMessage = quoted.message;
        }
        const tarjeta = {
          extendedTextMessage: {
            text: estilizar(fallback.text),
            matchedText: externalAdReply.sourceUrl,
            title: externalAdReply.title,
            description: externalAdReply.body,
            previewType: 0,
            jpegThumbnail: externalAdReply.thumbnail,
            contextInfo
          }
        };
        if (Buffer.isBuffer(externalAdReply.thumbnail)) {
          try {
            const { imageMessage } = await prepareWAMessageMedia(
              { image: externalAdReply.thumbnail },
              { upload: sock.waUploadToServer, mediaTypeOverride: 'thumbnail-link' }
            );
            if (imageMessage?.directPath) {
              tarjeta.extendedTextMessage.thumbnailDirectPath = imageMessage.directPath;
              tarjeta.extendedTextMessage.mediaKey = imageMessage.mediaKey;
              tarjeta.extendedTextMessage.mediaKeyTimestamp = imageMessage.mediaKeyTimestamp;
              tarjeta.extendedTextMessage.thumbnailWidth = imageMessage.width;
              tarjeta.extendedTextMessage.thumbnailHeight = imageMessage.height;
              tarjeta.extendedTextMessage.thumbnailSha256 = imageMessage.fileSha256;
              tarjeta.extendedTextMessage.thumbnailEncSha256 = imageMessage.fileEncSha256;
            }
          } catch {}
        }
        const enviado = await sock.relayMessage(to, tarjeta, {});
        registerPendingOptions(botNumberFor(sock), to, fallback.options);
        return enviado;
      }
      let content = { text: fallback.text };
      if (image) {
        try {
          content = { image: await prepareOutboundMedia(image), caption: fallback.text };
        } catch {}
      }
      const enviado = await sock.sendMessage(to, content, { quoted });
      registerPendingOptions(botNumberFor(sock), to, fallback.options);
      return enviado;
    };

    const cuentaBusiness = await isBusinessAccount();

    if (!buttonsEnabled()) {
      const enviado = await enviarComoTexto();
      if (enviado) return enviado;
    }

    const conLetras = (valor) => (typeof valor === 'string' ? estilizar(valor) : valor);
    const conSecciones = (secciones) => secciones?.map((seccion) => ({
      ...seccion,
      title: conLetras(seccion.title),
      rows: seccion.rows?.map((fila) => ({
        ...fila,
        title: conLetras(fila.title),
        description: conLetras(fila.description)
      }))
    }));

    let header;
    if (image) {
      const localImage = await prepareOutboundMedia(image);
      const media = await prepareWAMessageMedia({ image: localImage }, { upload: sock.waUploadToServer });
      header = { title: '', hasMediaAttachment: true, imageMessage: media.imageMessage };
    }

    const interactiveMessage = {
      ...(header ? { header } : {}),
      body: { text: estilizar(text) },
      ...(footer ? { footer: { text: estilizar(footer) } } : {}),
      nativeFlowMessage: {
        buttons: buttons.map((boton) => buildButton({
          ...boton,
          text: conLetras(boton.text),
          displayText: conLetras(boton.displayText),
          title: conLetras(boton.title),
          sections: conSecciones(boton.sections)
        })),
        messageVersion: 1,
        messageParamsJson: messageParamsJson || '{}'
      }
    };

    const content = {
      viewOnceMessage: {
        message: {
          messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
          interactiveMessage
        }
      }
    };

    const message = generateWAMessageFromContent(to, content, {
      userJid: sock.user?.id,
      quoted,
      messageId: generateMessageIDV2(sock.user?.id || '')
    });

    try {
      await sock.relayMessage(to, message.message, {
        messageId: message.key.id,
        additionalNodes: additionalNodes || interactiveNodes(to)
      });
    } catch (error) {
      console.error('[botones] WhatsApp rechazó los botones nativos, se envía la lista numerada:', error?.message || error);
      const enviado = await enviarComoTexto();
      if (enviado) return enviado;
      throw error;
    }

    rememberSent(message.key.id, to);

    if (cuentaBusiness) {
      vigilarRechazo(message.key.id, async () => {
        console.warn('[botones] WhatsApp rechazó los botones nativos en el ack, se envía la lista numerada.');
        await enviarComoTexto().catch(() => {});
      });
    }

    return message;
  };

  sock.sendAlbum = async (to, items, options = {}) => {
    if (!Array.isArray(items) || items.length < 2 || items.length > 30) {
      throw new RangeError('sendAlbum requiere entre 2 y 30 elementos');
    }
    if (items.some((item) => !item || (!item.image && !item.video) || (item.image && item.video))) {
      throw new TypeError('Cada elemento del álbum debe tener image o video, pero no ambos');
    }

    const counts = items.reduce((acc, item) => {
      acc[item.image ? 'image' : 'video'] += 1;
      return acc;
    }, { image: 0, video: 0 });

    const parent = await sock.sendMessage(to, {
      album: { expectedImageCount: counts.image, expectedVideoCount: counts.video }
    }, { quoted: options.quoted });

    const caption = options.caption || options.text || '';
    const messages = [parent];

    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      messages.push(await sock.sendMessage(to, {
        ...item,
        albumParentKey: parent.key,
        caption: item.caption ?? (index === 0 && caption ? caption : undefined)
      }, { quoted: item.quoted || options.quoted }));
    }

    return {
      messages,
      key: parent.key,
      expectedImageCount: counts.image,
      expectedVideoCount: counts.video
    };
  };

  sock.groups = {
    all: () => sock.groupFetchAllParticipating(),
    add: (group, participants) => sock.groupParticipantsUpdate(group, participants, 'add'),
    kick: (group, participants) => sock.groupParticipantsUpdate(group, participants, 'remove'),
    promote: (group, participants) => sock.groupParticipantsUpdate(group, participants, 'promote'),
    demote: (group, participants) => sock.groupParticipantsUpdate(group, participants, 'demote'),
    leave: (group) => sock.groupLeave(group),
    rename: (group, subject) => sock.groupUpdateSubject(group, subject),
    describe: (group, description) => sock.groupUpdateDescription(group, description),
    inviteCode: (group) => sock.groupInviteCode(group),
    everyoneTalks: (group) => sock.groupSettingUpdate(group, 'not_announcement'),
    onlyAdminsTalk: (group) => sock.groupSettingUpdate(group, 'announcement')
  };

  sock.profile = {
    pictureUrl: (jid, type = 'preview') => sock.profilePictureUrl(jid, type),
    block: (jid) => sock.updateBlockStatus(jid, 'block'),
    unblock: (jid) => sock.updateBlockStatus(jid, 'unblock'),
    exists: async (numbers) => {
      const list = Array.isArray(numbers) ? numbers : [numbers];
      const jids = list.filter(Boolean).map((value) => (String(value).includes('@') ? value : toPn(value)));
      const result = await sock.onWhatsApp(...jids.filter(Boolean));
      return (Array.isArray(result) ? result : []).map((entry) => ({
        exists: Boolean(entry?.exists),
        jid: entry?.jid,
        lid: entry?.lid
      }));
    }
  };

  const rawEv = sock.ev;
  const ev = new EventEmitter();
  ev.setMaxListeners(0);

  const emitParticipants = (event = {}) => {
    const participantsInfo = (event.participants || []).map((participant) => {
      learnIdentity(participant.id, participant.lid);
      if (participant.phoneNumber) learnIdentity(participant.id, toPn(participant.phoneNumber));
      return {
        id: participant.id,
        lid: participant.lid,
        phoneNumber: participant.phoneNumber,
        admin: participant.admin
      };
    });

    ev.emit('group-participants.update', {
      id: event.id,
      author: event.author,
      authorPn: sock.resolveJid(event.author),
      action: event.action,
      participants: participantsInfo.map((participant) => participant.id),
      participantsInfo,
      timestamp: event.timestamp,
      offline: event.offline
    });
  };

  const handlers = {
    'messages.upsert': ([update = {}]) => {
      for (const msg of update.messages || []) {
        learnFromMessage(msg);
        ev.emit('messages.upsert', msg, update.type);
      }
    },
    'group-participants.update': ([event]) => emitParticipants(event),
    'groups.upsert': ([update]) => learnParticipants(update?.participants),
    'groups.update': ([updates]) => {
      for (const update of Array.isArray(updates) ? updates : []) learnParticipants(update?.participants);
    },
    'contacts.upsert': ([list]) => learnContacts(list),
    'contacts.update': ([list]) => learnContacts(list),
    'messaging-history.set': ([data]) => learnContacts(data?.contacts),
    'connection.update': ([update = {}]) => {
      if (update.connection === 'open') {
        state.isOpen = true;
        learnIdentity(sock.user?.id, sock.user?.lid);
      } else if (update.connection === 'close') {
        state.isOpen = false;
      }
    }
  };

  const REPLACED_EVENTS = new Set(['messages.upsert', 'group-participants.update']);

  for (const [name, handle] of Object.entries(handlers)) {
    rawEv.on(name, (...args) => {
      try {
        handle(args);
      } catch (error) {
        console.error(`[baileys:${name}]`, error);
      }
      if (!REPLACED_EVENTS.has(name)) ev.emit(name, ...args);
    });
  }

  for (const name of EVENT_PASSTHROUGH) {
    rawEv.on(name, (...args) => ev.emit(name, ...args));
  }

  sock.ev = ev;
  sock.on = ev.on.bind(ev);
  sock.off = ev.off.bind(ev);
  sock.once = ev.once.bind(ev);

  const rawSendMessage = sock.sendMessage.bind(sock);
  sock.sendMessage = async (jid, content, options = {}) => {
    const result = await rawSendMessage(jid, conToqueTemporada(estilizarContenido(content)), options);
    rememberSent(result?.key?.id, jid);
    return result;
  };

  return sock;
};

export const createSocket = (options = {}) => augmentSocket(makeWASocket(options));

const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGTSTP'];

const SESSION_DEAD_REASONS = new Set(['loggedOut', 'badSession', 'forbidden', 'multideviceMismatch']);
const NO_RELAUNCH_REASONS = new Set(['connectionReplaced']);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const withTimeout = (promise, ms) => Promise.race([Promise.resolve(promise), sleep(ms)]);

export const clientProfiles = {
  ubuntu: (browser = 'Chrome') => Browsers.ubuntu(browser)
};

export const parsePhoneNumber = (value) => {
  const digits = String(value ?? '').replace(/\D/g, '');
  return /^\d{8,15}$/.test(digits) ? digits : null;
};

export const formatPairingCode = (code) => {
  const text = String(code || '');
  return text.length === 8 ? `${text.slice(0, 4)}-${text.slice(4)}` : text;
};

export const promptPhone = async (question, { input = process.stdin, output = process.stdout, attempts = 3, invalid } = {}) => {
  if (!input.isTTY) return null;
  const rl = readline.createInterface({ input, output });
  try {
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const number = parsePhoneNumber(await rl.question(question));
      if (number) return number;
      if (invalid) output.write(`${invalid}\n`);
    }
    return null;
  } finally {
    rl.close();
  }
};

const reasonFromDisconnect = (lastDisconnect) => {
  const error = lastDisconnect?.error;
  const code = error?.output?.statusCode ?? error?.code;
  return DisconnectReason[code] || 'connectionClosed';
};

export class Launcher extends EventEmitter {
  constructor(options = {}) {
    super({ captureRejections: true });
    const {
      session = 'session',
      phoneNumber,
      instanceMode = INSTANCE_MODE.STANDALONE,
      setup,
      autoReset = true,
      maxRelaunches = 4,
      relaunchWindowMs = 10 * 60 * 1000,
      relaunchDelayMs = 1500,
      signals = false,
      exit = true,
      printCode = true,
      on,
      ...socketOptions
    } = options;

    if (setup !== undefined && typeof setup !== 'function') {
      throw new TypeError('setup debe ser una función');
    }

    if (!Object.values(INSTANCE_MODE).includes(instanceMode)) {
      throw new TypeError(`instanceMode inválido: ${String(instanceMode)}`);
    }

    this.session = session;
    this.phoneOption = phoneNumber;
    this.instanceMode = instanceMode;
    this.resolvedPhone = null;
    this.setup = setup;
    this.autoReset = autoReset;
    this.maxRelaunches = maxRelaunches;
    this.relaunchWindowMs = relaunchWindowMs;
    this.relaunchDelayMs = relaunchDelayMs;
    this.signalList = signals === true ? SIGNALS : Array.isArray(signals) ? signals : [];
    this.exitOnSignal = exit;
    this.printCode = printCode;
    this.socketOptions = socketOptions;

    this.sock = null;
    this.first = null;
    this.stopping = false;
    this.relaunchTimes = [];
    this.relaunchTimer = null;
    this.cleanup = null;
    this.signalHandlers = new Map();

    this.on('error', () => {});
    if (on && typeof on === 'object') {
      for (const [event, handler] of Object.entries(on)) this.on(event, handler);
    }
  }

  get isOpen() {
    return Boolean(this.sock?.isOpen);
  }

  start() {
    const first = new Promise((resolve, reject) => {
      this.first = { resolve, reject };
    });
    first.catch(() => {});
    this.hookSignals();
    this.launch().catch((error) => this.fatal('launch-error', error));
    return first;
  }

  resolveSessionPath() {
    return typeof this.session === 'string' ? path.resolve(this.session) : null;
  }

  async resolvePhone() {
    const option = this.phoneOption;
    if (option === undefined || option === null) return null;
    const value = typeof option === 'function' ? await option() : option;
    if (value === undefined || value === null || value === '') return null;
    const phone = parsePhoneNumber(value);
    if (!phone) throw new TypeError('El número debe tener entre 8 y 15 dígitos, incluyendo el código de país');
    return phone;
  }

  waitForPairingReady(sock, timeoutMs = 30000) {
    return new Promise((resolve) => {
      let timer = null;
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        sock.ev.off('connection.update', onUpdate);
        resolve();
      };
      const onUpdate = (update = {}) => {
        if (update.qr || update.connection === 'close') finish();
      };
      timer = setTimeout(finish, timeoutMs);
      timer.unref?.();
      sock.ev.on('connection.update', onUpdate);
    });
  }

  async launch() {
    if (this.stopping) return;

    this.emit('status', { state: 'connecting' });

    const sessionPath = this.resolveSessionPath();
    let auth;
    try {
      auth = await useMultiFileAuthState(sessionPath || 'session');
    } catch (error) {
      if (/corrupt|invalid|unexpected/i.test(String(error?.message)) && this.autoReset && sessionPath) {
        this.clearSession();
        return this.relaunch('corrupt-session');
      }
      return this.fatal('auth-error', error);
    }

    let version;
    try {
      ({ version } = await fetchLatestBaileysVersion());
    } catch {
      version = undefined;
    }

    let phone = null;
    if (!auth.state.creds.registered) {
      delete auth.state.creds.me;
      delete auth.state.creds.pairingCode;
      if (!this.resolvedPhone) {
        try {
          this.resolvedPhone = await this.resolvePhone();
        } catch (error) {
          return this.fatal('invalid-phone', error);
        }
      }
      phone = this.resolvedPhone;
    }
    this.showQr = !auth.state.creds.registered && !phone;

    const config = {
      ...this.socketOptions,
      auth: auth.state,
      printQRInTerminal: false,
      syncFullHistory: this.socketOptions.syncFullHistory ?? false,
      markOnlineOnConnect: this.socketOptions.markOnlineOnConnect ?? false
    };
    if (version) config.version = version;
    if (this.socketOptions.queryTimeoutMs) config.defaultQueryTimeoutMs = this.socketOptions.queryTimeoutMs;

    let sock;
    try {
      sock = createSocket(config);
    } catch (error) {
      return this.fatal('connect-error', error);
    }

    if (this.stopping) {
      await withTimeout(Promise.resolve(sock.end?.()).catch(() => {}), 5000);
      return;
    }

    this.sock = sock;
    sock.zenbotInstanceMode = this.instanceMode;
    this.cleanup = null;

    sock.ev.on('creds.update', async () => {
      try {
        await auth.saveCreds();
      } catch (error) {
        if (sessionPath && !fs.existsSync(sessionPath)) {
          this.emit('issue', { type: 'session-deleted' });
          return;
        }
        this.emit('issue', { type: 'save-error', error });
      }
    });

    sock.ev.on('connection.update', (update) => this.onConnectionUpdate(update));

    if (!auth.state.creds.registered && phone) {
      try {
        await this.waitForPairingReady(sock);
        const code = await sock.requestPairingCode(phone);
        const formatted = formatPairingCode(code);
        this.emit('status', { state: 'pairing' });
        if (!this.emit('pairing-code', code, formatted) && this.printCode) {
          process.stdout.write(`${formatted}\n`);
        }
      } catch (error) {
        this.emit('issue', { type: 'pairing-error', error });
      }
    }

    if (this.setup) {
      try {
        const cleanup = await this.setup(sock, this);
        if (typeof cleanup === 'function') this.cleanup = cleanup;
        else if (cleanup && typeof cleanup.stop === 'function') this.cleanup = () => cleanup.stop();
      } catch (error) {
        this.emit('issue', { type: 'setup-error', error });
      }
    }

    this.emit('socket', sock);
  }

  onConnectionUpdate(update = {}) {
    if (this.stopping) return;

    if (update.qr) {
      this.emit('qr', update.qr);
      if (this.showQr && !this.listenerCount('qr')) qrcode.generate(update.qr, { small: true });
    }

    if (update.connection === 'open') {
      this.relaunchTimes = [];
      this.emit('status', { state: 'open' });
      this.emit('open', this.sock);
      const first = this.first;
      this.first = null;
      first?.resolve(this);
      return;
    }

    if (update.connection !== 'close') return;

    const reason = reasonFromDisconnect(update.lastDisconnect);
    const error = update.lastDisconnect?.error;

    if (NO_RELAUNCH_REASONS.has(reason)) {
      return this.fatal(reason, error);
    }

    if (SESSION_DEAD_REASONS.has(reason)) {
      if (!this.autoReset) return this.fatal(reason, error);
      this.clearSession();
      return this.relaunch(reason);
    }

    this.emit('status', { state: 'reconnecting', reason, name: reason });
    return this.relaunch(reason, { silent: true });
  }

  clearSession() {
    const sessionPath = this.resolveSessionPath();
    if (!sessionPath) return;
    fs.rmSync(sessionPath, { recursive: true, force: true });
  }

  async retireSocket() {
    const sock = this.sock;
    this.sock = null;
    if (this.cleanup) {
      try {
        await this.cleanup();
      } catch (error) {
        this.emit('issue', { type: 'cleanup-error', error });
      }
      this.cleanup = null;
    }
    if (sock) await withTimeout(Promise.resolve(sock.end?.()).catch(() => {}), 5000);
  }

  async relaunch(why, { silent = false } = {}) {
    if (this.stopping) return;

    const now = Date.now();
    this.relaunchTimes = this.relaunchTimes.filter((time) => now - time < this.relaunchWindowMs);
    if (this.relaunchTimes.length >= this.maxRelaunches) {
      return this.fatal('too-many-relaunches');
    }
    this.relaunchTimes.push(now);

    if (!silent) this.emit('status', { state: 'relaunching', why });

    await this.retireSocket();
    if (this.stopping) return;

    clearTimeout(this.relaunchTimer);
    this.relaunchTimer = setTimeout(() => {
      this.launch().catch((error) => this.fatal('launch-error', error));
    }, this.relaunchDelayMs);
    this.relaunchTimer.unref?.();
  }

  fatal(reason, error) {
    if (this.stopping) return;
    const first = this.first;
    this.first = null;
    first?.reject(error instanceof Error ? error : new Error(String(reason)));
    this.emit('fatal', { reason, error });
    void this.stop().catch(() => {});
  }

  async stop() {
    this.stopping = true;
    clearTimeout(this.relaunchTimer);
    this.unhookSignals();
    await this.retireSocket();
  }

  async logout() {
    this.stopping = true;
    clearTimeout(this.relaunchTimer);
    this.unhookSignals();
    const sock = this.sock;
    this.sock = null;
    if (sock) {
      if (sock.isOpen) await withTimeout(Promise.resolve(sock.logout?.()).catch(() => {}), 5000);
      await withTimeout(Promise.resolve(sock.end?.()).catch(() => {}), 3000);
    }
  }

  hookSignals() {
    for (const signal of this.signalList) {
      if (this.signalHandlers.has(signal)) continue;
      const handler = () => {
        this.stop()
          .catch(() => {})
          .finally(() => {
            if (this.exitOnSignal) process.exit(0);
          });
      };
      this.signalHandlers.set(signal, handler);
      process.on(signal, handler);
    }
  }

  unhookSignals() {
    for (const [signal, handler] of this.signalHandlers) process.off(signal, handler);
    this.signalHandlers.clear();
  }
}

export const createLauncher = (options = {}) => new Launcher(options);

export const start = (options = {}) => {
  const launcher = createLauncher(options);
  setMainLauncher(launcher);
  return launcher.start();
};
