import { AsyncLocalStorage } from 'node:async_hooks';

const storage = new AsyncLocalStorage();

export const runWithBotBranding = (numero, fn) =>
  storage.run(numero ? String(numero) : null, fn);

export const currentBotNumber = () => storage.getStore() || null;
