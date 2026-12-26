import fs from 'fs';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { exec } from 'node:child_process';
import { AsyncLocalStorage } from 'node:async_hooks';

/* ─────────────── temporales ─────────────── */

export const GLOBAL_TMP = join(process.cwd(), 'tmp');

fs.mkdirSync(GLOBAL_TMP, { recursive: true });
process.env.TMPDIR = GLOBAL_TMP;
process.env.TEMP = GLOBAL_TMP;
process.env.TMP = GLOBAL_TMP;

export const runtimePath = (prefix = 'file', extension = '') =>
  join(GLOBAL_TMP, `zenbot-${prefix}-${randomUUID()}${extension ? `.${extension.replace(/^\./, '')}` : ''}`);

export const cleanOrphanTmp = () => {
  try {
    for (const entry of fs.readdirSync(GLOBAL_TMP)) {
      fs.rmSync(join(GLOBAL_TMP, entry), { recursive: true, force: true });
    }
  } catch (error) {
    console.error('[cleanOrphanTmp] Error limpiando temporales:', error);
  }
};

/* ─────────────── consola ─────────────── */

const reset = '\x1b[0m';
const gray = '\x1b[90m';
const magenta = '\x1b[38;2;168;85;247m';
const cyan = '\x1b[38;2;6;182;212m';
const WIDTH = 46;

export const colors = { reset, gray, magenta, cyan };

const visibleLength = (text) => text.replace(/\x1b\[[0-9;]*m/g, '').length;
const fit = (text) => text + ' '.repeat(Math.max(0, WIDTH - 2 - visibleLength(text)));
const row = (text = '') => `${gray}│${reset}  ${fit(text)}${gray}│${reset}`;

export const box = (title, lines = []) => {
  const border = '─'.repeat(WIDTH);
  const out = [
    `${gray}┌${border}┐${reset}`,
    row(`${magenta}✦${reset} ${title}`),
    `${gray}├${border}┤${reset}`,
    ...lines.map(row),
    `${gray}└${border}┘${reset}`
  ];
  console.log(`\n${out.join('\n')}\n`);
};

/* ─────────────── procesos ─────────────── */

export const execAsync = (command, { timeout = 0 } = {}) =>
  new Promise((resolve, reject) => {
    exec(command, { timeout, maxBuffer: 1024 * 1024 * 16 }, (error, stdout, stderr) => {
      if (error) return reject(error);
      resolve({ stdout, stderr });
    });
  });

/* ─────────────── marca del bot actual ─────────────── */

const storage = new AsyncLocalStorage();

export const runWithBotBranding = (numero, fn) =>
  storage.run(numero ? String(numero) : null, fn);

export const currentBotNumber = () => storage.getStore() || null;

/* ─────────────── modo de instancia ─────────────── */

export const INSTANCE_MODE = Object.freeze({
  STANDALONE: 'standalone',
  MANAGED_SUBBOT: 'managed-subbot'
});

export const getInstanceMode = (sock) => {
  const mode = sock?.zenbotInstanceMode;
  return mode === INSTANCE_MODE.STANDALONE || mode === INSTANCE_MODE.MANAGED_SUBBOT
    ? mode
    : null;
};

export const resolveSubBotInstanceMode = ({ instanceMode, source } = {}) => {
  if (instanceMode !== undefined) {
    if (instanceMode !== INSTANCE_MODE.STANDALONE && instanceMode !== INSTANCE_MODE.MANAGED_SUBBOT) {
      throw new TypeError(`instanceMode inválido: ${String(instanceMode)}`);
    }
    return instanceMode;
  }
  return source === 'portal' ? INSTANCE_MODE.MANAGED_SUBBOT : INSTANCE_MODE.STANDALONE;
};

/* ─────────────── socket principal ─────────────── */

let mainLauncher = null;

const digitsOf = (value) => String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');

export const setMainLauncher = (launcher) => {
  mainLauncher = launcher ?? null;
};

export const isMainConnected = () => Boolean(mainLauncher?.isOpen);

export const mainIdentityJids = () => (mainLauncher?.sock
  ? [mainLauncher.sock.user?.id, mainLauncher.sock.user?.lid].filter(Boolean)
  : []);

export const liveMainNumber = () => {
  if (!mainLauncher?.isOpen) return '';
  return digitsOf(mainLauncher.sock?.user?.id);
};
