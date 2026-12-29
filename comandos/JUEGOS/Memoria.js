import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';

const EMOJIS = ['🍎', '🍇', '🍉', '🍋', '🍒', '🍓', '🥑', '🍍'];
const TOTAL = EMOJIS.length * 2;
const LADO = 4;
const PREMIO = 400;
const TIEMPO_MS = 10 * 60 * 1000;

const partidas = new Map();
const moneda = ZenConfig.currencies.zencoins.emoji;

const mezclar = (lista) => {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

function tableroNuevo() {
  const cartas = mezclar([...EMOJIS, ...EMOJIS]).map((emoji, i) => ({ id: i + 1, emoji, abierta: false, resuelta: false }));
  return cartas;
}

function dibujar(p) {
  const filas = [];
  for (let y = 0; y < LADO; y++) {
    const celdas = [];
    for (let x = 0; x < LADO; x++) {
      const carta = p.cartas[y * LADO + x];
      const visible = carta.abierta || carta.resuelta;
      const contenido = visible ? carta.emoji : '⬜';
      const id = String(carta.id).padStart(2, '0');
      celdas.push(`${contenido} ${visible ? '  ' : id}`);
    }
    filas.push(celdas.join('  '));
  }
  return filas.join('\n');
}

function pista(p) {
  if (!p.primera) return '';
  return `\n\n> 🃏 Primera carta: *${p.primera.id}* ${p.cartas[p.primera.id - 1].emoji} — elegí la segunda`;
}

export default new ZenCommand('memoria')
  .addAlias('memoriagame', 'pares', 'memory')
  .setCooldown(3)
  .setCategory('Juegos')
  .requireRegistration()
  .setUsage('[a] [b] | stop')
  .onExecute(async (ctx) => {
    const chatId = ctx.chat;
    const prefix = ZenConfig.prefix;
    const args = (ctx.args || []).map((a) => String(a).toLowerCase());

    if (args[0] === 'stop' || args[0] === 'fin' || args[0] === 'rendirse') {
      const p = partidas.get(chatId);
      if (!p) return ctx.reply(`『 ⚠️ 』 *SIN PARTIDA*\n\n> Empezá con *${prefix}memoria*`);
      if (p.jugador !== ctx.userKey) return ctx.reply(`『 ⚠️ 』 *NO ES TU PARTIDA*`);
      partidas.delete(chatId);
      await ctx.react('🏳️');
      return ctx.reply(`『 🏳️ 』 *PARTIDA CERRADA*\n\n> Encontraste *${p.pares}/8* pares`);
    }

    let p = partidas.get(chatId);
    if (!p) {
      if (args[0]) {
        await ctx.react('⚠️');
        return ctx.reply(`『 ⚠️ 』 *SIN PARTIDA*\n\n> Empezá con *${prefix}memoria*`);
      }
      p = { jugador: ctx.userKey, cartas: tableroNuevo(), primera: null, pares: 0, intentos: 0 };
      partidas.set(chatId, p);
      const timer = setTimeout(() => {
        if (partidas.get(chatId) === p) partidas.delete(chatId);
      }, TIEMPO_MS);
      timer.unref?.();
      await ctx.react('🃏');
      return ctx.reply(
        `『 🃏 』 *MEMORIA*\n\n\`\`\`\n${dibujar(p)}\n\`\`\`\n\n` +
        `> Encontrá los *8 pares* de emojis\n> Elegí dos cartas por turno: *${prefix}memoria 3 7*\n> ⏱️ Tenés 10 minutos`
      );
    }

    if (p.jugador !== ctx.userKey) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *PARTIDA AJENA*\n\n> @${String(p.jugador).split('@')[0]} está jugando`);
    }

    const numeros = args.map((a) => parseInt(a, 10)).filter((n) => Number.isFinite(n));
    if (numeros.length < 2) {
      await ctx.react('🃏');
      return ctx.reply(
        `『 🃏 』 *MEMORIA*\n\n\`\`\`\n${dibujar(p)}\n\`\`\`${pista(p)}\n\n` +
        `> Elegí dos cartas: *${prefix}memoria 3 7*`
      );
    }

    const [a, b] = numeros;
    if (a === b || a < 1 || b < 1 || a > TOTAL || b > TOTAL) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *CARTAS INVÁLIDAS*\n\n> Elegí dos números distintos del *1* al *${TOTAL}*`);
    }

    const cartaA = p.cartas[a - 1];
    const cartaB = p.cartas[b - 1];
    if (cartaA.resuelta || cartaB.resuelta) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *CARTA YA ABIERTA*\n\n> Esa pareja ya está resuelta, elegí otras`);
    }

    p.intentos++;
    p.primera = null;

    if (cartaA.emoji === cartaB.emoji) {
      cartaA.resuelta = true;
      cartaB.resuelta = true;
      p.pares++;

      if (p.pares >= EMOJIS.length) {
        partidas.delete(chatId);
        const user = await ctx.getUser();
        user.zencoins += PREMIO;
        await user.save();
        await ctx.react('🏆');
        return ctx.reply(
          `『 🏆 』 *¡MEMORIA COMPLETA!*\n\n\`\`\`\n${dibujar(p)}\n\`\`\`\n\n` +
          `> Pares: *8/8* · Intentos: *${p.intentos}*\n> 💰 +${PREMIO} ${moneda}`
        );
      }

      await ctx.react('✅');
      return ctx.reply(
        `『 ✅ 』 *¡PAR ENCONTRADO!*\n\n\`\`\`\n${dibujar(p)}\n\`\`\`\n\n` +
        `> Pares: *${p.pares}/8* · Intentos: *${p.intentos}*\n> Seguí con otra pareja`
      );
    }

    await ctx.react('❌');
    return ctx.reply(
      `『 ❌ 』 *NO ERA PAREJA*\n\n` +
      `> Carta *${a}*: ${cartaA.emoji}\n> Carta *${b}*: ${cartaB.emoji}\n\n` +
      `\`\`\`\n${dibujar(p)}\n\`\`\`\n\n` +
      `> Pares: *${p.pares}/8* · Intentos: *${p.intentos}*\n> Elegí dos cartas nuevas`
    );
  });
