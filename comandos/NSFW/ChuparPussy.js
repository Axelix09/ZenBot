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
    await ctx.reply(`『 ❌ 』 *ERROR*\n\n> Se me trabó la carga 😵‍💫 Probá de nuevo en un rato.`);
  }
}

async function sendNsfwReaction(ctx, { list, caption, needsTarget = true }) {
  const target = ctx.mentions?.[0] || ctx.quotedParticipant;

  if (!target && needsTarget) {
    await ctx.react('⚠️');
    return ctx.reply(
      `『 ⚠️ 』 *USUARIO REQUERIDO*\n\n> Revisá cómo lo escribiste 🧐\n\n` +
      `> Mencioná o respondé a alguien primero 🧐\n` +
      `> *Ejemplo:* ${ZenConfig.prefix}${ctx.commandName.toLowerCase()} @usuario`
    );
  }

  const subject = target || ctx.sender;
  const name1 = ctx.rawMsg.pushName || ctx.sender.split('@')[0];
  const name2 = `@${subject.split('@')[0]}`;
  const text = caption.replace(/\{name1\}/g, name1).replace(/\{name2\}/g, name2);

  return deliver(ctx, list, text, [subject]);
}

const CAPTION = `『 👅 』 *PUSSY LICK*\n\n> *{name1}* le come el coño a *{name2}* hasta hacerla temblar 💦`;

export default new ZenCommand('chuparpussy')
  .addAlias('pussylick', 'chuparcoño', 'lamerpussy', 'nsfwpussy', 'xxxpussy')
  .setCooldown(2)
  .setCategory('Nsfw')
  .setNSFW()
  .requireRegistration()
  .setUsage('@usuario')
  .onExecute((ctx) => sendNsfwReaction(ctx, { list: 'pussylick', caption: CAPTION }));
  