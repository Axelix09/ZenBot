
import { currentBotNumber } from './zen-branding.js';
import { getSubBotSettings } from './subbot-settings.js';

const PENDING_TTL_MS = 3 * 60 * 1000;
const PENDING_MAX = 500;
const RESPUESTA_NUMERO = /^[@#$.!?\s]*(\d{1,2})[.)]?\s*$/;

const pendientes = new Map();

const soloDigitos = (valor) => String(valor ?? '').split('@')[0].split(':')[0].replace(/\D/g, '');

// El bot principal no tiene subbotNumber: usamos el número de la sesión para
// que las respuestas numeradas funcionen igual en principal y en subbots.
export const botNumberFor = (sock) => soloDigitos(sock?.subbotNumber) || soloDigitos(sock?.user?.id) || null;

export const buttonsEnabled = () => {
  try {
    const numero = currentBotNumber();
    if (!numero) return true;
    return getSubBotSettings(numero).buttons !== 'off';
  } catch {
    return true;
  }
};

const limpiarExpirados = () => {
  const ahora = Date.now();
  for (const [clave, valor] of pendientes) {
    if (valor.expires < ahora) pendientes.delete(clave);
  }
};

export const registerPendingOptions = (numero, chat, opciones) => {
  if (!numero || !chat || !Array.isArray(opciones) || !opciones.length) return;
  limpiarExpirados();
  if (pendientes.size >= PENDING_MAX) pendientes.delete(pendientes.keys().next().value);
  pendientes.set(`${numero}:${chat}`, { options: opciones, expires: Date.now() + PENDING_TTL_MS });
};

export const hasPendingChoice = (numero, chat, text) => {
  if (!numero || !chat) return false;
  const pendiente = pendientes.get(`${numero}:${chat}`);
  if (!pendiente || pendiente.expires < Date.now()) return false;
  const match = String(text ?? '').trim().match(RESPUESTA_NUMERO);
  if (!match) return false;
  const indice = Number(match[1]) - 1;
  return Number.isInteger(indice) && indice >= 0 && indice < pendiente.options.length;
};

export const pendingChoiceFor = (numero, chat, text) => {
  if (!numero || !chat) return null;
  const pendiente = pendientes.get(`${numero}:${chat}`);
  if (!pendiente) return null;
  if (pendiente.expires < Date.now()) {
    pendientes.delete(`${numero}:${chat}`);
    return null;
  }
  const limpio = String(text ?? '').trim();
  if (!limpio) return null;
  const match = limpio.match(RESPUESTA_NUMERO);
  if (!match) return null;
  const indice = Number(match[1]) - 1;
  if (!Number.isInteger(indice) || indice < 0 || indice >= pendiente.options.length) return null;
  pendientes.delete(`${numero}:${chat}`);
  return pendiente.options[indice].id;
};

const limpiarEtiqueta = (valor) => String(valor ?? '').replace(/\s+/g, ' ').trim();

export const buildButtonFallback = (options = {}) => {
  if (options.minimalFallback) {
    const text = String(options.text ?? '').trim();
    return text ? { text, options: [] } : null;
  }

  const opciones = [];
  const enlaces = [];

  for (const boton of Array.isArray(options.buttons) ? options.buttons : []) {
    if (!boton || typeof boton !== 'object') continue;

    if (boton.type === 'single_select' && Array.isArray(boton.sections)) {
      for (const seccion of boton.sections) {
        for (const fila of Array.isArray(seccion?.rows) ? seccion.rows : []) {
          if (!fila?.id) continue;
          const titulo = limpiarEtiqueta(fila.title);
          const extra = limpiarEtiqueta(fila.description);
          opciones.push({ label: extra ? `${titulo} — ${extra}` : titulo, id: fila.id });
        }
      }
      continue;
    }

    if (boton.type === 'cta_url' && boton.url) {
      enlaces.push(`\u232c ${limpiarEtiqueta(boton.text) || 'Enlace'}: ${boton.url}`);
      continue;
    }

    if (boton.id) {
      opciones.push({ label: limpiarEtiqueta(boton.text) || limpiarEtiqueta(boton.displayText) || 'Opción', id: boton.id });
    }
  }

  const partes = [String(options.text ?? '').trim()];
  if (enlaces.length) partes.push('', ...enlaces);

  if (opciones.length) {
    partes.push('');
    opciones.forEach((opcion, indice) => {
      partes.push(`*${indice + 1}.* ${opcion.label}`);
    });
    partes.push('', '> Responde con el número de la opción que quieras.');
  }

  const text = partes.join('\n').trim();
  if (!text) return null;
  return { text, options: opciones };
};
