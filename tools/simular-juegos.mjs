import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readdirSync } from 'node:fs';
import { ZenCommand } from '../lib/core/factory.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'comandos', 'JUEGOS');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const problemas = [];
const enviados = [];
let escenarios = 0;
let envios = 0;

const usuarios = new Map();

const usuario = (jid, nombre = 'Tester') => ({
  id: jid,
  name: nombre,
  registered: true,
  zencoins: 5000,
  kogen: 0,
  inventory: {},
  cooldowns: {},
  carreraStats: {},
  save: async () => true
});

function crearSock() {
  return {
    user: { id: '5491199999999@s.whatsapp.net' },
    sendMessage: async (destino, contenido) => {
      envios++;
      if (typeof contenido?.text === 'string' && !contenido.text.trim()) problemas.push('envío con texto vacío');
      if (contenido?.image && contenido.image.length < 100) problemas.push('imagen canvas vacía');
      return { key: { id: `msg-${envios}` } };
    },
    sendReaction: async () => true,
    sendPresenceUpdate: async () => true,
    groupMetadata: async () => ({
      participants: [
        '5491100000000@s.whatsapp.net',
        '5491100000001@s.whatsapp.net',
        '5491100000002@s.whatsapp.net'
      ].map((id) => ({ id }))
    }),
    profile: { pictureUrl: async () => 'https://cdn.popcat.xyz/avatar.png' },
    ev: { on() {}, off() {} },
    resolveJid: (jid) => jid,
    getJidAliases: () => []
  };
}

const sock = crearSock();

function crearCtx({ chat = '1203630@g.us', jid = '5491100000000@s.whatsapp.net', args = [], grupo = true, menciones = [] } = {}) {
  if (!usuarios.has(jid)) usuarios.set(jid, usuario(jid));
  const usuarioActual = usuarios.get(jid);

  const ctx = {
    sock,
    chat,
    isGroup: grupo,
    sender: jid,
    userKey: jid,
    args,
    mentions: menciones,
    commandName: '',
    rawMsg: { key: { id: `k-${Math.random()}`, remoteJid: chat, fromMe: false }, pushName: 'Tester', message: {} },
    reply: async (texto) => {
      envios++;
      if (typeof texto !== 'string' || !texto.trim()) problemas.push('reply vacío');
      enviados.push(texto);
      return { key: { id: `reply-${envios}` } };
    },
    react: async () => true,
    getUser: async () => usuarioActual,
    getUserById: async (jid2) => {
      if (!usuarios.has(jid2)) usuarios.set(jid2, usuario(jid2, 'Rival'));
      return usuarios.get(jid2);
    },
    isSameUser: async (a, b) => a === b,
    resolveTargetJid: (jid2) => jid2,
    isSenderAdmin: async () => true,
    isBotAdmin: async () => true
  };
  return ctx;
}

function mensaje(texto, jid = '5491100000000@s.whatsapp.net', chat = '1203630@g.us') {
  return {
    key: { id: `l-${Math.random()}`, remoteJid: chat, fromMe: false, participant: jid },
    message: { conversation: texto },
    pushName: 'Tester'
  };
}

const modulos = [];
for (const archivo of readdirSync(DIR).filter((f) => f.endsWith('.js'))) {
  try {
    const mod = await import(pathToFileURL(path.join(DIR, archivo)).href);
    const comandos = Object.values(mod).filter((v) => v instanceof ZenCommand);
    const listeners = Object.entries(mod)
      .filter(([clave, v]) => /Listener$/.test(clave) && v && typeof v.before === 'function')
      .map(([, v]) => v.before);
    modulos.push({ archivo, comandos, listeners });
    for (const c of comandos) c.__archivo = archivo;
    for (const l of listeners) l.__archivo = archivo;
  } catch (error) {
    problemas.push(`${archivo}: no se pudo importar → ${error.message}`);
  }
}

const comandos = modulos.flatMap((m) => m.comandos);
const listeners = modulos.flatMap((m) => m.listeners);
const porNombre = new Map();

for (const c of comandos) {
  if (porNombre.get(c.name) === c) continue;
  if (porNombre.has(c.name)) {
    problemas.push(`comando duplicado: .${c.name} en ${porNombre.get(c.name).__archivo} y ${c.__archivo}`);
    continue;
  }
  porNombre.set(c.name, c);
}

async function ejecutar(nombre, args = [], opciones = {}) {
  const cmd = porNombre.get(nombre);
  if (!cmd) {
    problemas.push(`no existe el comando .${nombre}`);
    return null;
  }
  const ctx = crearCtx({ args, ...opciones });
  ctx.commandName = nombre;
  escenarios++;
  const antes = usuarios.get(ctx.userKey)?.zencoins ?? 0;
  try {
    await cmd.handler(ctx);
  } catch (error) {
    problemas.push(`.${nombre} lanzó error: ${error.message}`);
  }
  const despues = usuarios.get(ctx.userKey)?.zencoins ?? 0;
  if (despues < 0) problemas.push(`.${nombre} dejó saldo negativo (${despues})`);
  if (antes !== despues && cmd.categoryName !== 'Juegos') problemas.push(`.${nombre} cambió saldo`);
  return ctx;
}

async function decir(ctx, texto) {
  const msg = mensaje(texto, ctx.userKey, ctx.chat);
  for (const listener of listeners) {
    try {
      await listener(msg, sock, ctx);
    } catch (error) {
      problemas.push(`listener de ${listener.__archivo} con "${texto.slice(0, 20)}" → ${error.message}`);
    }
  }
  escenarios++;
}

const probar = async (nombre, fn) => {
  const previos = problemas.length;
  try {
    await fn();
  } catch (error) {
    problemas.push(`${nombre}: ${error.message}`);
  }
  const estado = problemas.length === previos ? 'OK' : `${problemas.length - previos} fallo(s)`;
  console.log(`  ${estado.padEnd(12)} ${nombre}`);
};

console.log(`\nJuegos cargados: ${comandos.length} comandos, ${listeners.length} listeners\n`);

console.log('Prueba básica de todos los comandos (sin argumentos):');
for (const cmd of comandos) {
  await probar(`.${cmd.name}`, async () => {
    await ejecutar(cmd.name, []);
  });
}

console.log('\nPrueba de juegos interactivos:');

await probar('wordle', async () => {
  const ctx = await ejecutar('wordle', []);
  await decir(ctx, 'zzzzz');
  for (const palabra of ['perro', 'gatos', 'playa', 'nubes', 'campo']) await decir(ctx, palabra);
  await decir(ctx, 'fuego');
});

await probar('memoria', async () => {
  const ctx = await ejecutar('memoria', []);
  let terminado = false;
  for (let a = 1; a <= 16 && !terminado; a++) {
    for (let b = a + 1; b <= 16 && !terminado; b++) {
      await ejecutar('memoria', [String(a), String(b)]);
      if (enviados[enviados.length - 1]?.includes('MEMORIA COMPLETA')) terminado = true;
    }
  }
  if (!terminado) problemas.push('memoria no se completó con los 120 pares');
  void ctx;
});

await probar('tateti vs IA imposible (15 partidas)', async () => {
  for (let partida = 0; partida < 15; partida++) {
    const ctx = await ejecutar('ttt', ['ia', 'imposible']);
    await sleep(60);
    for (let turno = 0; turno < 9; turno++) {
      await decir(ctx, String(1 + Math.floor(Math.random() * 9)));
      await sleep(15);
      const ultimo = enviados[enviados.length - 1] || '';
      if (ultimo.includes('VICTORIA')) {
        problemas.push('la IA imposible perdió una partida');
        break;
      }
      if (ultimo.includes('DERROTA') || ultimo.includes('EMPATE')) break;
    }
  }
});

await probar('ahorcado (letras)', async () => {
  const ctx = await ejecutar('ahorcado', []);
  for (const letra of 'abcdefghijkmnñopqrstuvwxyz') {
    await decir(ctx, letra);
    const ultimo = enviados[enviados.length - 1] || '';
    if (ultimo.includes('PERDISTE') || ultimo.includes('GANASTE') || ultimo.includes('COMPLETASTE')) break;
  }
});

await probar('ppt ia', async () => {
  const ctx = await ejecutar('ppt', ['ia']);
  await decir(ctx, 'piedra');
});

await probar('mates', async () => {
  const ctx = await ejecutar('math', ['facil']);
  await decir(ctx, '0');
});

await probar('adivina', async () => {
  const ctx = await ejecutar('adivina', []);
  await decir(ctx, '50');
});

await probar('acertijo', async () => {
  const ctx = await ejecutar('acertijo', []);
  await decir(ctx, 'xyz');
});

await probar('sopa', async () => {
  await ejecutar('sopa', ['facil']);
  await ejecutar('sopapista', []);
  await ejecutar('sopafin', []);
});

await probar('trivia', async () => {
  const ctx = await ejecutar('trivia', ['1']);
  await decir(ctx, 'a');
  await ejecutar('cobrar', []);
});

await probar('banderas', async () => {
  const ctx = await ejecutar('bandera', ['facil']);
  await decir(ctx, 'argentina');
  await ejecutar('bandera', ['stop']);
});

await probar('capitales', async () => {
  const ctx = await ejecutar('capital', ['facil']);
  await decir(ctx, 'buenos aires');
  await ejecutar('capital', ['stop']);
});

await probar('carrera', async () => {
  await ejecutar('correr', ['100']);
  await ejecutar('izquierda', []);
  await ejecutar('abandonar', []);
});

await probar('deportes', async () => {
  await ejecutar('tiro', []);
  await ejecutar('bolos', []);
  await ejecutar('basket', []);
  await ejecutar('futbol', []);
});

await probar('dado con apuesta', async () => {
  await ejecutar('dado', ['100']);
});

await probar('edad', async () => {
  await ejecutar('edad', ['15/08/2004']);
});

await probar('parejas', async () => {
  await ejecutar('parejas', []);
});

await probar('azares rapidos', async () => {
  for (const nombre of ['suerte', 'moneda', 'calificar', 'elegir', 'numero', 'quien', 'apodo', 'bola', 'horoscopo', 'top', 'chiste', 'consejo', 'dato', 'frase', 'verdad', 'reto', 'cumplido', 'piropo']) {
    await ejecutar(nombre, nombre === 'elegir' ? ['pizza', 'sushi'] : nombre === 'calificar' ? ['test'] : ['test']);
  }
});

const cerrados = [...usuarios.values()].filter((u) => u.zencoins < 0);
if (cerrados.length) problemas.push(`saldo negativo en ${cerrados.length} usuario(s)`);

console.log(`\nEscenarios: ${escenarios} · Envíos: ${envios}`);
if (problemas.length) {
  console.log(`\nProblemas (${problemas.length}):`);
  for (const p of problemas) console.log(` - ${p}`);
  process.exit(1);
}
console.log('\nTodo OK: ningún juego lanzó errores ni quedó con saldo negativo.');
process.exit(0);
