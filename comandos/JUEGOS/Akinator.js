import axios from 'axios';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { getAkinatorClient } from '../../lib/scraping/dk/akinator.js';
import { getMessageCommandText } from '../../lib/messaging/command-input.js';
import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';

const sesiones = new Map();
const SESION_TTL_MS = 30 * 60 * 1000;

const normalizar = (texto) => String(texto || '')
  .trim()
  .toLowerCase()
  .replace(/[¡!¿?.,;:"']/g, '')
  .replace(/\s+/g, ' ');

const MAP = {
  'y': 0, 'si': 0, 'sí': 0, 's': 0, 'yes': 0, '1': 0, 'claro': 0, 'obvio': 0,
  'n': 1, 'no': 1, '2': 1,
  'idk': 2, 'nose': 2, 'no se': 2, 'ns': 2, '3': 2, 'no estoy seguro': 2,
  'p': 3, 'probablemente': 3, 'probable': 3, 'probablemente si': 3, 'probablemente sí': 3, '4': 3,
  'pn': 4, 'probablemente no': 4, '5': 4
};

const pref = () => ZenConfig.prefix;

const prefijosActivos = () => [...new Set([
  ZenConfig.prefix,
  ...(Array.isArray(ZenConfig.prefixes) ? ZenConfig.prefixes : [])
].filter((p) => typeof p === 'string' && p))];

const textoPregunta = (aki) => {
  const q = String(aki.question || 'Pensá en un personaje...').trim();
  return q.startsWith('¿') ? q : `¿${q}`;
};

const pregunta = (aki) => (
  `🎩 *ᴀᴋɪɴᴀᴛᴏʀ*\n\n` +
  `❓ ${textoPregunta(aki)}\n\n` +
  `📊 ᴘʀᴏɢʀᴇsᴏ: ${Number(aki.progression || 0).toFixed(1)}%\n\n` +
  `ʀᴇsᴘᴏɴᴅᴇ ᴄᴏɴ:\n` +
  `• *ʏ* — sɪ\n` +
  `• *ɴ* — ɴᴏ\n` +
  `• *ɪᴅᴋ* — ɴᴏ sᴇ\n` +
  `• *ᴘ* — ᴘʀᴏʙᴀʙʟᴇᴍᴇɴᴛᴇ\n` +
  `• *ᴘɴ* — ᴘʀᴏʙᴀʙʟᴇᴍᴇɴᴛᴇ ɴᴏ\n` +
  `• *ᴄᴏɴᴛɪɴᴜᴀʀ* — ᴏᴛʀᴀ ᴀᴅɪᴠɪɴᴀɴᴢᴀ\n\n` +
  `ᴘᴀʀᴀ ᴄᴀɴᴄᴇʟᴀʀ: ${pref()}akinator stop`
);

const guardarSesion = (key, datos) => {
  sesiones.set(key, { ...datos, expira: Date.now() + SESION_TTL_MS });
};

const obtenerSesion = (key) => {
  const datos = sesiones.get(key);
  if (!datos) return null;
  if (datos.expira < Date.now()) {
    sesiones.delete(key);
    return null;
  }
  return datos;
};

const respuestaGanadora = async (ctx, aki, win) => {
  const caption =
    `🎉 *¡ᴀᴅɪᴠɪɴé!*\n\n` +
    `🎭 *${win.name || 'Desconocido'}*\n` +
    (win.description ? `📝 ${win.description}\n` : '') +
    `📊 ᴘʀᴏɢʀᴇsᴏ: ${Number(aki.progression || 0).toFixed(1)}%\n\n` +
    `ᴠᴏʟᴠᴇ́ ᴀ ᴊᴜɢᴀʀ ᴄᴏɴ *${pref()}akinator start*`;
  if (win.pictureUrl) {
    try {
      await ctx.sock.sendMessage(ctx.chat, {
        image: await prepareOutboundMedia(win.pictureUrl),
        caption
      }, { quoted: ctx.rawMsg });
      return;
    } catch {}
  }
  return ctx.reply(caption);
};

const procesarRespuesta = async (ctx, key, aki, texto) => {
  const r = await aki.answer(texto);
  if (r?.won) {
    const win = aki.winResult || {};
    sesiones.delete(key);
    await ctx.react('🎉');
    return respuestaGanadora(ctx, aki, win);
  }
  if (r?.ko) {
    sesiones.delete(key);
    await ctx.react('😵');
    return ctx.reply(`😵 *ᴀᴋɪɴᴀᴛᴏʀ sᴇ ʀɪɴᴅɪᴏ*\n\n> No pude adivinar tu personaje esta vez.\n> Probá de nuevo con *${pref()}akinator start*`);
  }
  return ctx.reply(pregunta({ ...aki, question: r?.question || aki.question, progression: r?.progression ?? aki.progression }));
};

const continuarJuego = async (ctx, key, aki) => {
  const r = await aki.continue();
  if (r?.won) {
    const win = aki.winResult || {};
    sesiones.delete(key);
    await ctx.react('🎉');
    return respuestaGanadora(ctx, aki, win);
  }
  if (r?.ko) {
    sesiones.delete(key);
    await ctx.react('😵');
    return ctx.reply(`😵 *ᴀᴋɪɴᴀᴛᴏʀ sᴇ ʀɪɴᴅɪᴏ*\n\n> No pude adivinar tu personaje esta vez.\n> Probá de nuevo con *${pref()}akinator start*`);
  }
  return ctx.reply(pregunta({ ...aki, question: r?.question || aki.question, progression: r?.progression ?? aki.progression }));
};

const manejarTexto = async (ctx, key, texto) => {
  const t = normalizar(texto);
  if (!t) return false;

  const datos = obtenerSesion(key);
  if (!datos) return false;

  if (t === 'stop' || t === 'cancelar') {
    sesiones.delete(key);
    await ctx.react('👋');
    await ctx.reply('👋 ᴊᴜᴇɢᴏ ᴄᴀɴᴄᴇʟᴀᴅᴏ.');
    return true;
  }

  try {
    if (t === 'continuar' || t === 'otra' || t === 'otro') {
      await continuarJuego(ctx, key, datos.aki);
      return true;
    }

    const valor = MAP[t];
    if (valor === undefined) return false;

    guardarSesion(key, datos);
    await procesarRespuesta(ctx, key, datos.aki, valor);
    return true;
  } catch (e) {
    sesiones.delete(key);
    await ctx.react('❌');
    await ctx.reply(`❌ ${e?.message || 'Akinator se trabó. Iniciá otra vez con ' + pref() + 'akinator start'}`);
    return true;
  }
};

// Escucha respuestas sueltas ("Y", "Sí", "No"...) mientras haya una partida activa.
export async function before(msg, sock, ctx) {
  try {
    // Ignorar mensajes propios del bot.
    if (msg?.key?.fromMe || ctx.rawMsg?.key?.fromMe) return;

    const parsed = sock.parseMessage(msg);
    if (parsed?.fromMe) return;

    // Ignorar todo lo que no sea texto plano (audio, imagen, sticker, video, etc.).
    if (parsed?.media || parsed?.viewOnce) return;
    const tipoTexto = parsed?.type === 'conversation' || parsed?.type === 'extendedTextMessage';
    if (!tipoTexto) return;

    const texto = getMessageCommandText(parsed);
    if (!texto) return;
    if (prefijosActivos().some((p) => texto.startsWith(p))) return;

    // Solo responde quien tiene la partida activa.
    const key = ctx.sender;
    if (!key) return;
    if (!obtenerSesion(key)) return;
    const t = normalizar(texto);
    if (!t || (MAP[t] === undefined && !['stop', 'cancelar', 'continuar', 'otra', 'otro'].includes(t))) return;
    await manejarTexto(ctx, key, texto);
  } catch {}
}

export default new ZenCommand('akinator')
  .addAlias('aki')
  .setCooldown(1)
  .setCategory('Juegos')
  .setUsage('[start|stop|y|n|idk|p|pn|continuar]')
  .onExecute(async (ctx) => {
    const key = ctx.sender;
    const texto = ctx.args.join(' ').trim();
    const primero = normalizar(texto);

    if (!texto || primero === 'start' || primero === 'iniciar') {
      const existente = obtenerSesion(key);
      if (existente) return ctx.reply(`Ya hay un juego activo. Usá *${pref()}akinator stop* para cancelar.`);
      try {
        const AkinatorClient = await getAkinatorClient();
        const aki = new AkinatorClient({ language: 'es', theme: 1 });
        const r = await aki.start();
        guardarSesion(key, { aki });
        await ctx.react('🎩');
        return ctx.reply(pregunta({ ...aki, question: r?.question || aki.question, progression: r?.progression ?? aki.progression }));
      } catch (e) {
        await ctx.react('❌');
        return ctx.reply(`❌ No pude iniciar Akinator: ${e?.message || e}`);
      }
    }

    const datos = obtenerSesion(key);
    if (!datos) {
      return ctx.reply(`No hay juego activo. Iniciá con *${pref()}akinator start*`);
    }

    if (primero === 'stop' || primero === 'cancelar') {
      sesiones.delete(key);
      await ctx.react('👋');
      return ctx.reply('👋 ᴊᴜᴇɢᴏ ᴄᴀɴᴄᴇʟᴀᴅᴏ.');
    }

    try {
      if (primero === 'continuar' || primero === 'otra' || primero === 'otro') {
        return await continuarJuego(ctx, key, datos.aki);
      }

      const valor = MAP[primero];
      if (valor === undefined) {
        return ctx.reply(`Respuesta inválida: "${texto}". Usá *y* / *n* / *idk* / *p* / *pn*`);
      }

      guardarSesion(key, datos);
      return await procesarRespuesta(ctx, key, datos.aki, valor);
    } catch (e) {
      sesiones.delete(key);
      await ctx.react('❌');
      return ctx.reply(`❌ ${e?.message || 'Akinator se trabó. Iniciá otra vez.'}`);
    }
  });
