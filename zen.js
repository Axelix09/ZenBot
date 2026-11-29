import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { cleanOrphanTmp } from './lib/runtime/tmpdir.js';
import pino from 'pino';
import { start, clientProfiles, promptPhone, parsePhoneNumber } from './lib/baileys.js';
import { box, colors } from './lib/runtime/console-ui.js';
import { printBanner } from './lib/runtime/banner.js';
import { setupSocket } from './lib/runtime/socket-setup.js';
import { autoStartSubBots } from './lib/services/subbots.js';
import { startInternalApi } from './lib/server/internal-api.js';
import { connectDB } from './lib/database/db.js';
import { INSTANCE_MODE } from './lib/runtime/instance-mode.js';
import { startTunnel } from './lib/runtime/tunnel.js';
import { clearCatalogImageCache } from './lib/messaging/catalog.js';
import { Soul } from './soul.js';
import { ZenConfig } from './zen.config.js';

const { reset, magenta, cyan } = colors;

const SESSION_DIR = 'ZenSessions/main';
const SUBBOTS_DIR = path.join('ZenSessions', 'subbots');
const MAINTENANCE_INTERVAL_MS = 300000;

const configuredPhone = () => String(ZenConfig.botPhoneNumber || '').replace(/\D/g, '');

const readRegistered = (dir) => {
  try {
    return Boolean(JSON.parse(fs.readFileSync(path.join(dir, 'creds.json'), 'utf8'))?.registered);
  } catch {
    return false;
  }
};

const hasMainSession = () => readRegistered(SESSION_DIR);

const hasSubBotSessions = () => {
  try {
    return fs.readdirSync(SUBBOTS_DIR, { withFileTypes: true }).some((item) =>
      item.isDirectory() && /^\d{8,15}$/.test(item.name) && readRegistered(path.join(SUBBOTS_DIR, item.name))
    );
  } catch {
    return false;
  }
};

const isSubBotsOnly = () => !configuredPhone() && !hasMainSession() && hasSubBotSessions();

const waitForMainNumber = () => new Promise((resolve) => {
  if (!process.stdin.isTTY) return resolve(null);

  let settled = false;
  const finish = (value) => {
    if (settled) return;
    settled = true;
    rl.close();
    resolve(value);
  };

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: `  ${magenta}✦${cyan} NÚMERO ${reset}─── `
  });
  rl.prompt();
  rl.on('line', (line) => {
    const phone = parsePhoneNumber(line.trim());
    if (phone) return finish(phone);
    console.log(`  Ese número no vale 🤪 Escribilo con código de país (ej: ${magenta}5491122334455${reset})`);
    rl.prompt();
  });
  rl.on('close', () => finish(null));
  rl.on('SIGINT', () => finish(null));
});

process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason?.stack || reason);
});

process.on('uncaughtException', (error) => {
  console.error('[uncaughtException]', error?.stack || error);
});

const startMaintenance = () => {
  const timer = setInterval(() => {
    try {
      clearCatalogImageCache();
      if (global.gc) global.gc();
    } catch (error) {
      console.error('[maintenance] Error en limpieza:', error);
    }
  }, MAINTENANCE_INTERVAL_MS);
  timer.unref?.();
};

const resolvePhone = async () => {
  const configured = configuredPhone();

  if (configured) {
    box('VINCULACIÓN AUTOMÁTICA', ['Usando el número configurado 😎', `${cyan}${configured}${reset}`]);
    return configured;
  }

  box('VINCULACIÓN POR CÓDIGO', [
    'Para generar tu código de emparejamiento,',
    'ingresá tu número con código de país 😊',
    '',
    `Ejemplo: ${magenta}5491122334455${reset}`
  ]);

  return promptPhone(`  ${magenta}✦${cyan} NÚMERO ${reset}─── `, { invalid: 'Ese número no vale 🤨 Probá de nuevo.' });
};

let announced = false;

const launcherEvents = {
  'pairing-code': (code, formatted) => {
    box('CÓDIGO DE EMPAREJAMIENTO', ['', `${' '.repeat(14)}${cyan}${formatted}${reset}`, '', 'Válido por 2 minutos, ¡apurate! 😅']);
  },

  open: () => {
    if (announced) {
      console.log('[SESION] Conexión restablecida 😌');
      return;
    }
    announced = true;
    console.clear();
    box('CONEXIÓN EXITOSA', [`${cyan}${ZenConfig.botName}${reset} ya quedó enlazado de forma`, 'segura con los servidores de WhatsApp 😎']);
  },

  status: ({ state, reason, name, why }) => {
    if (state === 'reconnecting') console.log(`[SESION] Reconectando (${name ?? reason ?? 'sin motivo'})... 😅`);
    if (state === 'relaunching') box('REINICIANDO VINCULACIÓN', [`Motivo: ${why}`, 'La sesión local se reinicia sola, tranqui 😌']);
  },

  issue: ({ type, count, name, code, error }) => {
    if (type === 'sender-key-miss') return console.warn(`[baileys] ${count} mensajes de grupo sin sender key en 10s`);
    const detail = name || code || error?.message || '';
    if (/sender key id distinto|mensaje duplicado o viejo|Key used already or never filled/i.test(detail)) return;
    console.warn(`[baileys:${type}] ${detail}`);
  },

  fatal: ({ reason, error }) => {
    box('CONEXIÓN NO RECUPERABLE', [`Motivo: ${reason}`, error?.message || 'Revisá la sesión y volvé a iniciar 😢']);
    process.exit(1);
  }
};

async function main() {
  cleanOrphanTmp();
  await printBanner();
  await connectDB();
  await Soul.loadCommands();
  startMaintenance();
  startTunnel();

  // El servicio interno es el único que habla con Akirax y el que atiende al
  // portal y al panel. Sin credenciales configuradas no se expone nada.
  if (process.env.ZENBOT_SERVICE_TOKEN || process.env.ZENBOT_ADMIN_PASSWORD) {
    startInternalApi();
  }

  await autoStartSubBots().catch((error) => console.error('[subbots] Error al iniciar:', error));

  const launchMain = (phoneNumber = resolvePhone) => start({
    session: SESSION_DIR,
    instanceMode: INSTANCE_MODE.STANDALONE,
    phoneNumber,
    signals: true,
    setup: setupSocket,
    on: launcherEvents,
    logger: pino({ level: 'silent' }),
    browser: clientProfiles.ubuntu('Chrome'),
    syncFullHistory: false,
    markOnlineOnConnect: false,
    queryTimeoutMs: 20000
  });

  if (isSubBotsOnly()) {
    box('MODO SOLO SUB-BOTS', [
      'No hay bot principal vinculado en esta instalación 😎',
      `${cyan}${ZenConfig.botName}${reset} levanta los sub-bots guardados.`,
      '¿Querés un bot principal? Escribí tu número acá en la',
      'consola (con código de país) y lo vinculo al instante 📲',
      `También podés configurar ${magenta}botPhoneNumber${reset} en zen.config.js.`
    ]);

    const phone = await waitForMainNumber();
    if (phone) {
      await launchMain(phone);
      return;
    }

    setInterval(() => {}, 2147483647);
    return;
  }

  await launchMain();
}

main().catch((error) => {
  console.error('[zen] Error fatal:', error?.stack || error);
  process.exit(1);
});
