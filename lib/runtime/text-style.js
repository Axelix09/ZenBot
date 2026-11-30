// Traduce letras/dígitos "modernas" (Unicode matemático, fullwidth, small caps
// y lookalikes Cherokee/Griego/Cirílico usados por el estilo de ZenBot) a texto
// normal. Se aplica al enviar cuando el sub-bot elige el estilo normal.
// Los rangos matemáticos/fullwidth se generaron desde unicodedata, no a mano.

const RUNS = [
  ['ff01', 'ff5e', '!'],
  ['1d400', '1d419', 'A'],
  ['1d41a', '1d433', 'a'],
  ['1d434', '1d44d', 'A'],
  ['1d44e', '1d454', 'a'],
  ['1d456', '1d467', 'i'],
  ['1d468', '1d481', 'A'],
  ['1d482', '1d49b', 'a'],
  ['1d49c', '1d49c', 'A'],
  ['1d49e', '1d49f', 'C'],
  ['1d4a2', '1d4a2', 'G'],
  ['1d4a5', '1d4a6', 'J'],
  ['1d4a9', '1d4ac', 'N'],
  ['1d4ae', '1d4b5', 'S'],
  ['1d4b6', '1d4b9', 'a'],
  ['1d4bb', '1d4bb', 'f'],
  ['1d4bd', '1d4c3', 'h'],
  ['1d4c5', '1d4cf', 'p'],
  ['1d4d0', '1d4e9', 'A'],
  ['1d4ea', '1d503', 'a'],
  ['1d504', '1d505', 'A'],
  ['1d507', '1d50a', 'D'],
  ['1d50d', '1d514', 'J'],
  ['1d516', '1d51c', 'S'],
  ['1d51e', '1d537', 'a'],
  ['1d538', '1d539', 'A'],
  ['1d53b', '1d53e', 'D'],
  ['1d540', '1d544', 'I'],
  ['1d546', '1d546', 'O'],
  ['1d54a', '1d550', 'S'],
  ['1d552', '1d56b', 'a'],
  ['1d56c', '1d585', 'A'],
  ['1d586', '1d59f', 'a'],
  ['1d5a0', '1d5b9', 'A'],
  ['1d5ba', '1d5d3', 'a'],
  ['1d5d4', '1d5ed', 'A'],
  ['1d5ee', '1d607', 'a'],
  ['1d608', '1d621', 'A'],
  ['1d622', '1d63b', 'a'],
  ['1d63c', '1d655', 'A'],
  ['1d656', '1d66f', 'a'],
  ['1d670', '1d689', 'A'],
  ['1d68a', '1d6a3', 'a'],
  ['1d7ce', '1d7d7', '0'],
  ['1d7d8', '1d7e1', '0'],
  ['1d7e2', '1d7eb', '0'],
  ['1d7ec', '1d7f5', '0'],
  ['1d7f6', '1d7ff', '0'],
];

const NORMALIZE = new Map();
for (const [from, to, base] of RUNS) {
  const start = parseInt(from, 16);
  const end = parseInt(to, 16);
  const baseCode = base.codePointAt(0);
  for (let cp = start; cp <= end; cp += 1) NORMALIZE.set(cp, String.fromCodePoint(baseCode + (cp - start)));
}

// Las tablas small caps / Cherokee / Griego / Cirílico viven en
// lib/messaging/text.js (CHICA y TITULO). Ellas se registran aquí al cargar
// para que la reversa use una sola fuente de verdad.
export const registerReverse = (pairs) => {
  for (const [fancy, plain] of pairs) {
    for (const ch of fancy) NORMALIZE.set(ch.codePointAt(0), plain);
  }
};

export const toPlainText = (text) => {
  let changed = false;
  let out = '';
  for (const ch of String(text ?? '')) {
    const cp = ch.codePointAt(0);
    const plain = NORMALIZE.get(cp);
    if (plain) { out += plain; changed = true; }
    else out += ch;
  }
  return changed ? out : text;
};

import { currentBotNumber } from './zen-branding.js';
import { getSubBotSettings } from './subbot-settings.js';

export const isPlainStyle = () => {
  try {
    const numero = currentBotNumber();
    if (!numero) return false;
    return getSubBotSettings(numero).fontStyle === 'normal';
  } catch {
    return false;
  }
};

export const plainTextFor = (text) => (isPlainStyle() ? toPlainText(text) : text);
