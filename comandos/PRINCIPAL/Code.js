import { ZenCommand } from '../../lib/core/factory.js';
import { handleCodeCommand } from '../../lib/services/code-command.js';
import { INSTANCE_MODE, getInstanceMode } from '../../lib/runtime/instance-mode.js';
import {
  startSubBot,
  isRunning,
  hasSession,
  countRunning,
  getLimit,
  requesterNumber,
  isMainOwner,
  mainNumber,
  digits
} from '../../lib/services/subbots.js';
import { getSettings } from '../../lib/services/admin-store.js';

const DEFAULT_PORTAL_URL = 'https://luxinfinity.vercel.app/zenbot';
const executeCode = (ctx) => handleCodeCommand(ctx, {
  getInstanceMode,
  portalUrl: () => getSettings().portalUrl || DEFAULT_PORTAL_URL,
  startSubBot,
  isRunning,
  hasSession,
  countRunning,
  getLimit,
  requesterNumber,
  isMainOwner,
  mainNumber,
  digits,
  standaloneMode: INSTANCE_MODE.STANDALONE,
  managedSubbotMode: INSTANCE_MODE.MANAGED_SUBBOT
});

export default new ZenCommand('code')
  .setCooldown(8)
  .setCategory('principal')
  .setUsage('[número, solo propietario]')
  .onExecute(executeCode);
