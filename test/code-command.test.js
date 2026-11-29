import test from 'node:test';
import assert from 'node:assert/strict';
import { INSTANCE_MODE, getInstanceMode, resolveSubBotInstanceMode } from '../lib/runtime/instance-mode.js';
import { handleCodeCommand } from '../lib/services/code-command.js';

test('solo el marcador explícito clasifica la instancia; las credenciales no cambian el modo', () => {
  const previous = {
    serviceToken: process.env.ZENBOT_SERVICE_TOKEN,
    akiraxKey: process.env.AKIRAX_API_KEY,
    adminPassword: process.env.ZENBOT_ADMIN_PASSWORD
  };
  process.env.ZENBOT_SERVICE_TOKEN = 'configured-but-not-a-mode';
  process.env.AKIRAX_API_KEY = 'configured-but-not-a-mode';
  process.env.ZENBOT_ADMIN_PASSWORD = 'configured-but-not-a-mode';
  try {
    assert.equal(getInstanceMode({ zenbotInstanceMode: INSTANCE_MODE.STANDALONE }), 'standalone');
    assert.equal(getInstanceMode({ zenbotInstanceMode: INSTANCE_MODE.MANAGED_SUBBOT }), 'managed-subbot');
    assert.equal(getInstanceMode({}), null);
    assert.equal(getInstanceMode({ zenbotInstanceMode: 'unknown' }), null);
  } finally {
    if (previous.serviceToken === undefined) delete process.env.ZENBOT_SERVICE_TOKEN;
    else process.env.ZENBOT_SERVICE_TOKEN = previous.serviceToken;
    if (previous.akiraxKey === undefined) delete process.env.AKIRAX_API_KEY;
    else process.env.AKIRAX_API_KEY = previous.akiraxKey;
    if (previous.adminPassword === undefined) delete process.env.ZENBOT_ADMIN_PASSWORD;
    else process.env.ZENBOT_ADMIN_PASSWORD = previous.adminPassword;
  }
});

test('solo el origen portal habilita managed-subbot; las sesiones locales son standalone', () => {
  assert.equal(resolveSubBotInstanceMode({ source: 'portal' }), INSTANCE_MODE.MANAGED_SUBBOT);
  assert.equal(resolveSubBotInstanceMode({ source: 'local' }), INSTANCE_MODE.STANDALONE);
  assert.equal(resolveSubBotInstanceMode({}), INSTANCE_MODE.STANDALONE);
  assert.equal(resolveSubBotInstanceMode({ source: 'portal', instanceMode: INSTANCE_MODE.STANDALONE }), INSTANCE_MODE.STANDALONE);
  assert.throws(() => resolveSubBotInstanceMode({ instanceMode: 'unknown' }), /instanceMode inválido/);
});

test('managed-subbot conserva el enlace del portal y no inicia un pairing local', async () => {
  const replies = [];
  let started = false;
  const ctx = {
    sock: { zenbotInstanceMode: INSTANCE_MODE.MANAGED_SUBBOT },
    reply: async (message) => replies.push(message)
  };
  await handleCodeCommand(ctx, {
    getInstanceMode,
    portalUrl: () => 'https://luxinfinity.vercel.app/zenbot',
    startSubBot: () => { started = true; }
  });
  assert.equal(started, false);
  assert.match(replies[0], /https:\/\/luxinfinity\.vercel\.app\/zenbot/);
});

test('standalone entrega en el chat el código fresco que devuelve el callback de Baileys', async () => {
  const replies = [];
  let hooks;
  let startOptions;
  const ctx = {
    sock: { zenbotInstanceMode: INSTANCE_MODE.STANDALONE, user: { id: '5491110000000@s.whatsapp.net' } },
    sender: '5491122233344@s.whatsapp.net',
    args: [],
    react: async () => {},
    reply: async (message) => replies.push(message)
  };
  await handleCodeCommand(ctx, {
    getInstanceMode,
    portalUrl: () => 'https://luxinfinity.vercel.app/zenbot',
    standaloneMode: INSTANCE_MODE.STANDALONE,
    requesterNumber: (value) => value.sender.split('@')[0],
    digits: (value) => String(value || '').replace(/\D/g, ''),
    isMainOwner: () => false,
    mainNumber: () => '5491110000000',
    isRunning: () => false,
    countRunning: () => 0,
    getLimit: () => 10,
    hasSession: () => false,
    startSubBot: (number, callbacks, options) => {
      assert.equal(number, '5491122233344');
      hooks = callbacks;
      startOptions = options;
      return {};
    }
  });
  assert.deepEqual(startOptions, { instanceMode: INSTANCE_MODE.STANDALONE, source: 'local' });
  assert.match(replies[0], /GENERANDO CÓDIGO/);
  await hooks.onCode('ABCD-EFGH');
  assert.match(replies[1], /ABCD-EFGH/);
  assert.doesNotMatch(replies[1], /luxinfinity\.vercel\.app/);
});

test('el número del bot principal no se puede vincular como una segunda sesión', async () => {
  const replies = [];
  let started = false;
  const ctx = {
    sock: { zenbotInstanceMode: INSTANCE_MODE.STANDALONE, user: { id: '5491110000000@s.whatsapp.net' } },
    sender: '5491122233344@s.whatsapp.net',
    args: ['5491110000000'],
    react: async () => {},
    reply: async (message) => replies.push(message)
  };
  await handleCodeCommand(ctx, {
    getInstanceMode,
    requesterNumber: (value) => value.sender.split('@')[0],
    digits: (value) => String(value || '').replace(/\D/g, ''),
    isMainOwner: () => true,
    mainNumber: () => '',
    startSubBot: () => { started = true; }
  });
  assert.equal(started, false);
  assert.match(replies[0], /bot principal/);
});

test('modo no identificado falla de forma segura', async () => {
  const replies = [];
  let started = false;
  await handleCodeCommand({ sock: {}, reply: async (message) => replies.push(message) }, {
    getInstanceMode,
    startSubBot: () => { started = true; }
  });
  assert.equal(started, false);
  assert.match(replies[0], /no pude identificar/i);
});
