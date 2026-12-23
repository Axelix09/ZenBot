import fs from 'node:fs';
import path from 'node:path';
import { subBotParent, digits, hasSession, isRunning } from './subbots.js';

const BASE_DIR = path.resolve('ZenSessions', 'subbots');
const sessionDir = (numero) => path.join(BASE_DIR, numero);

const sessionNumbers = () => {
  try {
    return fs.readdirSync(BASE_DIR, { withFileTypes: true })
      .filter((item) => item.isDirectory() && /^\d{8,15}$/.test(item.name))
      .map((item) => item.name);
  } catch {
    return [];
  }
};

const writeParent = (numero, owner) => {
  const clean = digits(owner);
  if (!/^\d{8,15}$/.test(clean) || clean === digits(numero)) return false;
  try {
    fs.mkdirSync(sessionDir(numero), { recursive: true });
    fs.writeFileSync(path.join(sessionDir(numero), '.parent'), clean);
    return true;
  } catch {
    return false;
  }
};

// Instancias creadas antes del registro de dueño: no tienen archivo .parent.
export const isUnownedSubBot = (numero) => {
  const clean = digits(numero);
  if (!/^\d{8,15}$/.test(clean)) return false;
  if (!sessionNumbers().includes(clean)) return false;
  if (subBotParent(clean)) return false;
  return hasSession(clean) || isRunning(clean);
};

export const listUnownedSubBots = (owner) => {
  const clean = digits(owner);
  if (!clean) return [];
  return sessionNumbers()
    .filter((numero) => numero !== clean && isUnownedSubBot(numero))
    .map((numero) => ({ numero, running: isRunning(numero) }));
};

// El dueño del sub-bot adopta una instancia sin dueño. Solo se escribe si el
// archivo .parent no existe: una instancia con dueño nunca cambia de manos.
export const claimSubBot = (owner, numero) => {
  const clean = digits(owner);
  const target = digits(numero);
  if (!/^\d{8,15}$/.test(clean) || !/^\d{8,15}$/.test(target) || target === clean) return 'invalid';
  if (!isUnownedSubBot(target)) return subBotParent(target) ? 'taken' : 'missing';
  if (!writeParent(target, clean)) return 'error';
  return subBotParent(target) === clean ? 'ok' : 'error';
};
