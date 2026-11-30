import { ZenCommand } from '../../lib/core/factory.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ZenConfig } from '../../zen.config.js';
import { downloadBuffer } from '../../lib/media/buffer.js';
import { randomMedia } from '../../lib/scraping/nsfw.js';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'lib', 'database', 'json', 'nsfw');
const BLOCKED = /(^|[^a-z0-9])(loli|lolis|lolicon|lolikaku|shota|shotacon|underage|toddler|child|children|preteen|minor)([^a-z0-9]|$)/;
const VIDEO = /\.(mp4|webm|mov|m4v)(\?|$)/i;
const MAX_TRIES = 4;
const LIMIT = 40 * 1024 * 1024;

const cache = new Map();

const isBlocked = (url) => {
  let text = url;
  try { text = decodeURIComponent(url); } catch {}
  return BLOCKED.test(text.toLowerCase());
};

async function fetchRandomMedia(name) {
  for (let i = 0; i < MAX_TRIES; i++) {
    const url = await randomMedia(name).catch(() => null);
    if (!url) continue;
    try {
      const buffer = await downloadBuffer(url, {
        limit: LIMIT,
        timeout: 25000,
        headers: { Referer: `${new URL(url).origin}/` }
      });
      if (buffer.length > 1000) return { buffer, isVideo: VIDEO.test(url) };
    } catch {}
  }
  throw new Error('sin_media');
}

async function deliver(ctx, list, caption, mentions) {
  await ctx.react('🔞');
  try {
    const { buffer, isVideo } = await fetchRandomMedia(list);
    const content = isVideo
      ? { video: buffer, gifPlayback: true, caption, mentions }
      : { image: buffer, caption, mentions };
    await ctx.sock.sendMessage(ctx.chat, content, { quoted: ctx.rawMsg });
  } catch {
    await ctx.react('❌');
    await ctx.reply(`『 ❌ 』 *ERROR*\n\n> No pude traer el contenido ahora 😳 Probá de nuevo.`);
  }
}

async function sendNsfwReaction(ctx, { list, caption, needsTarget = true }) {
  const target = ctx.mentions?.[0] || ctx.quotedParticipant;

  if (!target && needsTarget) {
    await ctx.react('⚠️');
    return ctx.reply(
      `『 ⚠️ 』 *USUARIO REQUERIDO*\n\n` +
      `> Mencioná o respondé a alguien primero 🤨\n` +
      `> *Ejemplo:* ${ZenConfig.prefix}${ctx.commandName.toLowerCase()} @usuario`
    );
  }

  const subject = target || ctx.sender;
  const name1 = ctx.rawMsg.pushName || ctx.sender.split('@')[0];
  const name2 = `@${subject.split('@')[0]}`;
  const text = caption.replace(/\{name1\}/g, name1).replace(/\{name2\}/g, name2);

  return deliver(ctx, list, text, [subject]);
}

const FRASES = [
  `『 🔥 』 *PENETRADO COMO UNA PUTA*\n\n> Le metió la verga hasta el fondo a {name2}, lo dejó temblando y con el culo ardiendo 😄`,
  `『 💦 』 *PENETRADO SIN PIEDAD*\n\n> {name2} fue abierto de patas, follado duro y usado como un juguete hasta gemir sin control 🤔`,
  `『 🥵 』 *PENETRADO HASTA EL FONDO*\n\n> {name2} terminó exhausto, con la verga dentro hasta el último centímetro y pidiendo más 🙂`,
  `『 🔥 』 *PENETRADO COMO UN JUGUETE SEXUAL*\n\n> {name2} recibió cada embestida brutal hasta quedar roto y lleno de semen 😄`,
  `『 💦 』 *PENETRADO BRUTALMENTE*\n\n> Entre sudor, gemidos y cachetadas, {name2} fue follado hasta perder la voz y las fuerzas 😌`,
  `『 🥵 』 *PENETRADO A LO BESTIA*\n\n> {name2} fue usado como carne barata, sin descanso, sin condón y sin compasión alguna 🙂`,
  `『 💦 』 *PENETRADO HASTA ROMPERLO*\n\n> {name2} quedó hecho mierda, sudando, temblando y con el agujero dilatado al máximo 😉`,
  `『 🔥 』 *PENETRADO SIN CONTROL*\n\n> {name2} fue follado como animal, con embestidas salvajes hasta llenarlo todo 🫤`,
  `『 💦 』 *PENETRADO HASTA LLORAR*\n\n> {name2} terminó con lágrimas de placer, el culo rojo y pidiendo clemencia... pero no la tuvo 😉`,
  `『 🔥 』 *PENETRADO EN CADA ORIFICIO*\n\n> Le metieron por delante y por detrás a {name2}, lo dejaron exhausto y babeando 😄`,
  `『 💦 』 *PENETRADO SALVAJEMENTE*\n\n> Entre gritos y gemidos, {name2} fue destrozado hasta no poder caminar derecho 🙂`,
  `『 🥵 』 *PENETRADO HASTA EL LÍMITE*\n\n> {name2} sintió cada centímetro, cada embestida, hasta quedar con el culo en llamas 😉`
];

const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];

export default new ZenCommand('penetrar')
  .addAlias('penetrado')
  .setCooldown(2)
  .setCategory('Nsfw')
  .setNSFW()
  .requireRegistration()
  .setUsage('@usuario')
  .onExecute((ctx) => sendNsfwReaction(ctx, { list: 'penetrar', caption: pickRandom(FRASES) }));
  