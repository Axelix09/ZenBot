import { ZenCommand } from '../../lib/core/factory.js';
import { getMessageBody } from '../../lib/messaging/command-input.js';
import { ZenConfig } from '../../zen.config.js';
import { palabras } from '../../lib/database/games/palabras.js';
import { renderAhorcadoTablero } from '../../lib/media/juegos-canvas.js';

const partidas = new Map();
const VIDAS_MAX = 6;
const PREMIO_BASE = 500;

const HORCA = [
  `  +---+\n  |   |\n      |\n      |\n      |\n      |\n=========`,
  `  +---+\n  |   |\n  O   |\n      |\n      |\n      |\n=========`,
  `  +---+\n  |   |\n  O   |\n  |   |\n      |\n      |\n=========`,
  `  +---+\n  |   |\n  O   |\n /|   |\n      |\n      |\n=========`,
  `  +---+\n  |   |\n  O   |\n /|\\  |\n      |\n      |\n=========`,
  `  +---+\n  |   |\n  O   |\n /|\\  |\n /    |\n      |\n=========`,
  `  +---+\n  |   |\n  O   |\n /|\\  |\n / \\  |\n      |\n=========`
];

function nombreCorto(jid) { return jid.split('@')[0]; }

function elegirPalabra() {
  const entrada = palabras[Math.floor(Math.random() * palabras.length)];
  if (typeof entrada === 'string') return { palabra: entrada.toLowerCase(), categoria: null };
  return { palabra: entrada.palabra.toLowerCase(), categoria: entrada.categoria || null };
}

function esPalabraCompleta(p) {
  return p.palabra.split('').every(l => l === ' ' || p.descubiertas.has(l));
}

function calcularPremio(vidasRestantes, bonus = false) {
  const porVida = 150;
  const bonusAdi = 400;
  return PREMIO_BASE + (vidasRestantes * porVida) + (bonus ? bonusAdi : 0);
}

function dibujarEstado(p) {
  const progreso = p.palabra.split('').map(l => l === ' ' ? '  ' : (p.descubiertas.has(l) ? l : '_')).join(' ');
  const letrasUsadas = [...p.usadas].sort().join(' ') || '—';
  const vidasEmoji = ''.repeat(p.vidas) + '🖤'.repeat(VIDAS_MAX - p.vidas);
  return `\`\`\`\n${HORCA[VIDAS_MAX - p.vidas]}\`\`\`\n> ${vidasEmoji}\n> \`${progreso}\`\n> Letras usadas: \`${letrasUsadas}\``;
}

function letrasRestantes(p) {
  return p.palabra.split('').filter(l => l !== ' ' && !p.descubiertas.has(l));
}

const moneda = ZenConfig.currencies.zencoins.emoji;

async function enviarAhorcado(ctx, p, caption) {
  try {
    const imagen = await renderAhorcadoTablero({
      palabra: p.palabra,
      descubiertas: p.descubiertas,
      usadas: p.usadas,
      vidas: p.vidas,
      vidasMax: VIDAS_MAX,
      categoria: p.categoria,
      premioMax: calcularPremio(VIDAS_MAX),
      moneda
    });
    return await ctx.sock.sendMessage(ctx.chat, { image: imagen, caption }, { quoted: ctx.rawMsg });
  } catch (e) {
    console.error('[ahorcado canvas]', e?.message || e);
    return ctx.reply(`${caption}\n\n${dibujarEstado(p)}`);
  }
}

export default new ZenCommand('ahorcado')
  .addAlias('ah', 'hangman', 'forca')
  .setCooldown(2)
  .setCategory('Juegos')
  .requireRegistration()
  .onExecute(async (ctx) => {
    const chatId = ctx.chat;
    const sender = ctx.userKey;
    const prefix = ZenConfig.prefix;

    if (partidas.has(chatId)) {
      const p = partidas.get(chatId);
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *PARTIDA ACTIVA*\n\n> Ya hay una partida en marcha\n> Jugador: @${nombreCorto(p.jugador)}\n> Enviá una letra sin prefijo 🤨\n> *${prefix}adivinar <palabra>*\n> *${prefix}pista* | *${prefix}rendirme*\n\n${dibujarEstado(p)}`
      );
    }

    const { palabra, categoria } = elegirPalabra();
    const p = {
      jugador: sender,
      palabra,
      categoria,
      descubiertas: new Set(),
      usadas: new Set(),
      vidas: VIDAS_MAX,
      pistas: 0,
      inicio: Date.now()
    };
    partidas.set(chatId, p);

    const premioMax = calcularPremio(VIDAS_MAX);
    await ctx.react('🪢');

    let msg = `『 🪢 』 *AHORCADO*\n\n`;
    if (categoria) msg += `✦ *Categoría:* ${categoria}\n`;
    msg += `✦ *Palabra de ${palabra.length} letras*\n`;
    msg += `✦ *Premio máximo:* ${premioMax} ${moneda}\n`;
    msg += `✦ *${prefix}pista* para revelar una letra (−1 vida)\n\n`;
    msg += `> Enviá una letra sin prefijo\n> *${prefix}adivinar <palabra>* | *${prefix}rendirme*`;

    return enviarAhorcado(ctx, p, msg);
  });

export const cmdPista = new ZenCommand('pista')
  .setCategory('Juegos')
  .setHidden(true)
  .requireRegistration()
  .onExecute(async (ctx) => {
    const chatId = ctx.chat;
    const sender = ctx.userKey;

    if (!partidas.has(chatId)) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *SIN PARTIDA*\n\n> Iniciá con *${ZenConfig.prefix}ahorcado*`);
    }

    const p = partidas.get(chatId);
    if (p.jugador !== sender) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *NO ES TU PARTIDA*`);
    }

    if (p.vidas <= 1) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *SIN VIDAS SUFICIENTES*\n\n> Necesitás al menos *2 vidas* para pedir pista 🥲`);
    }

    const restantes = letrasRestantes(p);
    if (!restantes.length) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *YA NO QUEDAN LETRAS*`);
    }

    const letraRevelada = restantes[Math.floor(Math.random() * restantes.length)];
    p.descubiertas.add(letraRevelada);
    p.usadas.add(letraRevelada);
    p.vidas--;
    p.pistas++;

    if (esPalabraCompleta(p)) {
      partidas.delete(chatId);
      const premio = calcularPremio(p.vidas);
      const user = await ctx.getUser();
      user.zencoins += premio;
      await user.save();

      await ctx.react('🏆');
      return enviarAhorcado(ctx, p,
        `『 🏆 』 *¡COMPLETASTE LA PALABRA!*\n\n> Palabra: *${p.palabra.toUpperCase()}*\n> Premio: +${premio} ${moneda}`
      );
    }

    partidas.set(chatId, p);
    await ctx.react('💡');
    return enviarAhorcado(ctx, p,
      `『 💡 』 *PISTA: ${letraRevelada.toUpperCase()}* (−1 vida)\n\n> Enviá una letra | *${ZenConfig.prefix}adivinar <palabra>* | *${ZenConfig.prefix}rendirme*`
    );
  });

export const cmdAdivinar = new ZenCommand('adivinar')
  .addAlias('adi', 'guess')
  .setCategory('Juegos')
  .setHidden(true)
  .requireRegistration()
  .setUsage('<palabra>')
  .onExecute(async (ctx) => {
    const chatId = ctx.chat;
    const sender = ctx.userKey;
    const palabra = ctx.args.join(' ');

    if (!partidas.has(chatId)) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *SIN PARTIDA*\n\n> Iniciá con *${ZenConfig.prefix}ahorcado*`);
    }

    const p = partidas.get(chatId);
    if (p.jugador !== sender) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *NO ES TU PARTIDA*`);
    }

    if (!palabra) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *USO*\n\n> *${ZenConfig.prefix}adivinar <palabra>*`);
    }

    const intento = palabra.toLowerCase().trim();

    if (intento === p.palabra) {
      partidas.delete(chatId);
      const premio = calcularPremio(p.vidas, true);
      const user = await ctx.getUser();
      user.zencoins += premio;
      await user.save();

      await ctx.react('🏆');
      return enviarAhorcado(ctx, p,
        `『 🏆 』 *¡ADIVINASTE DE UNA!*\n\n> Palabra: *${p.palabra.toUpperCase()}*\n> Premio: +${premio} ${moneda}`
      );
    }

    p.vidas -= 2;
    if (p.vidas < 0) p.vidas = 0;

    if (p.vidas === 0) {
      partidas.delete(chatId);
      await ctx.react('💀');
      return enviarAhorcado(ctx, p,
        `『 💀 』 *INCORRECTO Y SIN VIDAS*\n\n> Creo que te faltó algo\n> La palabra era: *${p.palabra.toUpperCase()}*`
      );
    }

    partidas.set(chatId, p);
    await ctx.react('❌');
    return enviarAhorcado(ctx, p,
      `『 ❌ 』 *INCORRECTO. −2 vidas*\n\n> Enviá una letra | *${ZenConfig.prefix}adivinar <palabra>* | *${ZenConfig.prefix}rendirme*`
    );
  });

export const cmdRendirme = new ZenCommand('rendirme')
  .addAlias('giveup')
  .setCategory('Juegos')
  .setHidden(true)
  .requireRegistration()
  .onExecute(async (ctx) => {
    const chatId = ctx.chat;
    const sender = ctx.userKey;

    if (!partidas.has(chatId)) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *SIN PARTIDA*`);
    }

    const p = partidas.get(chatId);
    if (p.jugador !== sender) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *NO ES TU PARTIDA*`);
    }

    partidas.delete(chatId);
    await ctx.react('🏳️');
    return ctx.reply(
      `『 🏳️ 』 *TE RENDISTE*\n\n> La palabra era: *${p.palabra.toUpperCase()}*`
    );
  });

export const ahorcadoListener = {
  before: async (msg, sock, ctx) => {
    if (ctx.rawMsg.key.fromMe) return;
    if (!ctx.isGroup) return;

    const chatId = ctx.chat;
    const sender = ctx.userKey;

    if (!partidas.has(chatId)) return;
    const p = partidas.get(chatId);
    if (p.jugador !== sender) return;

    const body = getMessageBody(msg);
    if (!body) return;
    if (body.startsWith(ZenConfig.prefix)) return;

    const letra = body.trim().toLowerCase();
    if (!/^\p{L}$/u.test(letra)) return;

    if (p.usadas.has(letra)) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *LETRA YA USADA*\n\n> Ya enviaste la letra *${letra.toUpperCase()}*`);
    }

    p.usadas.add(letra);

    if (p.palabra.includes(letra)) {
      p.descubiertas.add(letra);

      if (esPalabraCompleta(p)) {
        partidas.delete(chatId);
        const premio = calcularPremio(p.vidas);
        const user = await ctx.getUser();
        user.zencoins += premio;
        await user.save();

        await ctx.react('🏆');
        return enviarAhorcado(ctx, p,
          `『 🏆 』 *¡GANASTE!*\n\n> Palabra: *${p.palabra.toUpperCase()}*\n> Premio: +${premio} ${moneda}`
        );
      }

      partidas.set(chatId, p);
      await ctx.react('✅');
      return enviarAhorcado(ctx, p,
        `『 ✅ 』 *${letra.toUpperCase()}* está en la palabra\n\n> Enviá otra letra | *${ZenConfig.prefix}adivinar <palabra>* | *${ZenConfig.prefix}rendirme*`
      );
    } else {
      p.vidas--;

      if (p.vidas === 0) {
        partidas.delete(chatId);
        await ctx.react('💀');
        return enviarAhorcado(ctx, p,
          `『 💀 』 *PERDISTE*\n\n> Qué mala suerte 😢\n> La palabra era: *${p.palabra.toUpperCase()}*`
        );
      }

      partidas.set(chatId, p);
      await ctx.react('❌');
      return enviarAhorcado(ctx, p,
        `『 ❌ 』 *${letra.toUpperCase()}* no está en la palabra\n\n> Enviá otra letra | *${ZenConfig.prefix}adivinar <palabra>* | *${ZenConfig.prefix}rendirme*`
      );
    }
  }
};
