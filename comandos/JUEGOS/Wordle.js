import { ZenCommand } from '../../lib/core/factory.js';
import { getMessageBody } from '../../lib/messaging/command-input.js';
import { ZenConfig } from '../../zen.config.js';

const VERDE = '🟩';
const AMARILLO = '🟨';
const GRIS = '⬛';
const INTENTOS_MAX = 6;
const PREMIO_BASE = 150;
const PREMIO_POR_INTENTO = 120;
const TECLADO = 'abcdefghijklmnñopqrstuvwxyz';

const PALABRAS = [
  'perro', 'gatos', 'lunas', 'playa', 'nubes', 'campo', 'fuego', 'tigre', 'raton', 'balon',
  'libro', 'mesas', 'silla', 'reloj', 'papel', 'tazas', 'dedos', 'noche', 'dardo', 'hielo',
  'verde', 'negra', 'blusa', 'rojos', 'cielo', 'tierra', 'piedra', 'arena', 'llama', 'sueño',
  'amigo', 'amiga', 'novio', 'novia', 'dulce', 'saldo', 'carro', 'motos', 'buses', 'trenes',
  'barco', 'velas', 'torre', 'muros', 'puerta', 'venta', 'llave', 'cajas', 'bolsa', 'plato',
  'tenedor', 'cuchara', 'vasos', 'copas', 'vino', 'cerveza', 'queso', 'panes', 'leche', 'miel',
  'limon', 'fruta', 'peras', 'uvas', 'mango', 'cocos', 'nueces', 'tomate', 'papas', 'arroz',
  'carne', 'pollo', 'pesca', 'huevo', 'salsa', 'juego', 'dados', 'cartas', 'fichas', 'premio',
  'suerte', 'fama', 'poder', 'magia', 'hechizo', 'bruja', 'magos', 'reyes', 'reina', 'principe',
  'castillo', 'dragón', 'hadas', 'duende', 'tesoro', 'oro', 'plata', 'cobre', 'metal', 'acero',
  'robot', 'naves', 'espacio', 'estrella', 'sol', 'luz', 'sombra', 'noche', 'frio', 'calor',
  'lluvia', 'viento', 'trueno', 'rayo', 'nieve', 'hielo', 'arena', 'isla', 'selva', 'monte'
];

const partidas = new Map();
const moneda = ZenConfig.currencies.zencoins.emoji;

const normalizar = (texto) => String(texto || '')
  .trim()
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-zñ]/g, '');

const VALIDAS = [...new Set(PALABRAS.map(normalizar))].filter((p) => p.length === 5);

function elegirPalabra() {
  return VALIDAS[Math.floor(Math.random() * VALIDAS.length)];
}

function evaluar(palabra, intento) {
  const letrasPalabra = palabra.split('');
  const resultado = Array(5).fill(GRIS);

  for (let i = 0; i < 5; i++) {
    if (intento[i] === letrasPalabra[i]) {
      resultado[i] = VERDE;
      letrasPalabra[i] = null;
    }
  }

  for (let i = 0; i < 5; i++) {
    if (resultado[i] === VERDE) continue;
    const idx = letrasPalabra.indexOf(intento[i]);
    if (idx !== -1 && letrasPalabra[idx] !== null) {
      resultado[i] = AMARILLO;
      letrasPalabra[idx] = null;
    }
  }

  return resultado;
}

function dibujar(p) {
  const filas = p.intentos.map((intento) => {
    const marcas = evaluar(p.palabra, intento);
    return `${intento.split('').map((l) => l.toUpperCase()).join(' ')}\n${marcas.join('')}`;
  });
  const vacias = INTENTOS_MAX - p.intentos.length;
  for (let i = 0; i < vacias; i++) filas.push('⬜ ⬜ ⬜ ⬜ ⬜');
  return filas.join('\n');
}

function teclado(p) {
  const estados = new Map();
  for (const intento of p.intentos) {
    const marcas = evaluar(p.palabra, intento);
    intento.split('').forEach((letra, i) => {
      const actual = estados.get(letra);
      const nuevo = marcas[i];
      if (actual === VERDE) return;
      if (actual === AMARILLO && nuevo !== VERDE) return;
      estados.set(letra, nuevo);
    });
  }
  const usadas = [...estados.keys()].join(' ').toUpperCase();
  return usadas || '—';
}

function textoAyuda(prefix) {
  return `『 📝 』 *WORDLE*\n\n> Adiviná la palabra de *5 letras* en *6 intentos*\n\n` +
    `${VERDE} letra en su lugar\n${AMARILLO} letra en la palabra, otro lugar\n${GRIS} letra que no está\n\n` +
    `> ${prefix}wordle — empezar\n> ${prefix}wordle fin — rendirse\n> Escribí tu palabra sin prefijo`;
}

export default new ZenCommand('wordle')
  .addAlias('palabra', 'wordle5')
  .setCooldown(3)
  .setCategory('Juegos')
  .requireRegistration()
  .setHidden(false)
  .onExecute(async (ctx) => {
    const chatId = ctx.chat;
    const prefix = ZenConfig.prefix;
    const sub = String(ctx.args?.[0] || '').toLowerCase();

    if (sub === 'ayuda' || sub === 'help') {
      return ctx.reply(textoAyuda(prefix));
    }

    if (sub === 'fin' || sub === 'rendirse' || sub === 'stop') {
      const p = partidas.get(chatId);
      if (!p) return ctx.reply(`『 ⚠️ 』 *SIN PARTIDA*\n\n> Empezá con *${prefix}wordle*`);
      if (p.jugador !== ctx.userKey) return ctx.reply(`『 ⚠️ 』 *NO ES TU PARTIDA*`);
      partidas.delete(chatId);
      await ctx.react('🏳️');
      return ctx.reply(`『 🏳️ 』 *TE RENDISTE*\n\n> La palabra era: *${p.palabra.toUpperCase()}*`);
    }

    if (partidas.has(chatId)) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *PARTIDA ACTIVA*\n\n> @${String(ctx.userKey).split('@')[0]} ya está jugando\n\n` +
        `\`\`\`\n${dibujar(partidas.get(chatId))}\n\`\`\``
      );
    }

    const p = { jugador: ctx.userKey, palabra: elegirPalabra(), intentos: [], inicio: Date.now() };
    partidas.set(chatId, p);

    const timer = setTimeout(() => {
      if (partidas.get(chatId) === p) partidas.delete(chatId);
    }, 10 * 60 * 1000);
    timer.unref?.();

    await ctx.react('📝');
    return ctx.reply(
      `『 📝 』 *WORDLE*\n\n\`\`\`\n${dibujar(p)}\n\`\`\`\n\n` +
      `> Escribí una palabra de *5 letras* sin prefijo\n> Tenés *${INTENTOS_MAX}* intentos y *10 minutos*`
    );
  });

export const wordleListener = {
  before: async (msg, sock, ctx) => {
    if (ctx.rawMsg.key.fromMe) return;

    const chatId = ctx.chat;
    const p = partidas.get(chatId);
    if (!p) return;
    if (p.jugador !== ctx.userKey) return;

    const body = getMessageBody(msg);
    if (!body || body.startsWith(ZenConfig.prefix)) return;

    const intento = normalizar(body);
    if (intento.length !== 5) return;
    if (!/^[a-zñ]+$/.test(intento)) return;
    if (!VALIDAS.includes(intento)) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *PALABRA NO VÁLIDA*\n\n> Probá con otra de 5 letras`);
    }
    if (p.intentos.includes(intento)) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *YA LA PROBASTE*\n\n> Esa palabra ya la enviada`);
    }

    p.intentos.push(intento);
    const gano = intento === p.palabra;
    const sinIntentos = p.intentos.length >= INTENTOS_MAX;

    if (gano || sinIntentos) {
      partidas.delete(chatId);
      const premio = gano ? PREMIO_BASE + PREMIO_POR_INTENTO * (INTENTOS_MAX - p.intentos.length) : 0;
      if (premio) {
        const user = await ctx.getUser();
        user.zencoins += premio;
        await user.save();
      }
      await ctx.react(gano ? '🏆' : '💀');
      return ctx.reply(
        `${gano ? '『 🏆 』 *¡ACERTASTE!*' : '『 💀 』 *SIN INTENTOS*'}\n\n` +
        `\`\`\`\n${dibujar(p)}\n\`\`\`\n\n` +
        `> Palabra: *${p.palabra.toUpperCase()}*\n` +
        (gano ? `> 💰 +${premio} ${moneda}` : `> Probá otra con *${ZenConfig.prefix}wordle*`)
      );
    }

    await ctx.react('✅');
    return ctx.reply(
      `『 📝 』 *WORDLE — ${p.intentos.length}/${INTENTOS_MAX}*\n\n\`\`\`\n${dibujar(p)}\n\`\`\`\n\n` +
      `> Usadas: ${teclado(p)}\n> Escribí otra palabra de 5 letras`
    );
  }
};
