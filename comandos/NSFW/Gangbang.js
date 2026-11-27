import { ZenCommand } from '../../lib/core/factory.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

function sendNsfwRandom(ctx, list, title) {
  const caption = `『 🔞 』 *${title.toUpperCase()}*\n\n> @${ctx.sender.split('@')[0]} solicitó contenido +18 😄`;
  return deliver(ctx, list, caption, [ctx.sender]);
}

export default new ZenCommand('gangbang')
  .addAlias('nsfwgangbang', 'xxxgangbang', 'orgia')
  .setCooldown(3)
  .setCategory('Nsfw')
  .setNSFW()
  .requireRegistration()
  .onExecute((ctx) => sendNsfwRandom(ctx, 'gangbang', 'GANGBANG'));
  