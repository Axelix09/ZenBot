import { AsyncLocalStorage } from 'node:async_hooks';

// Contexto por mensaje: mientras se procesa un mensaje de un sub-bot,
// ZenConfig (canal y economia) resuelve los valores personalizados de ese
// sub-bot. Si no hay sub-bot (bot principal) se usan los valores globales.
const storage = new AsyncLocalStorage();

export const runWithBotBranding = (numero, fn) =>
  storage.run(numero ? String(numero) : null, fn);

export const currentBotNumber = () => storage.getStore() || null;
