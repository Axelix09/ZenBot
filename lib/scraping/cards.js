import { createCanvas, loadImage } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import { ensureBratFont, FONT_NAME } from './fonts.js';

const W = 1600, H = 900;
const FONT_PATH = fileURLToPath(new URL('../../public/fonts/Arimo-Bold.ttf', import.meta.url));

let fontPromise = null;
function ensureFont() {
  if (!fontPromise) fontPromise = ensureBratFont(FONT_PATH);
  return fontPromise;
}

async function loadAvatar(url) {
  if (!url) return null;
  try { return await loadImage(url); } catch { return null; }
}

function gradientBg(ctx, c1, c2) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawAvatar(ctx, img, x, y, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  if (img) {
    const scale = Math.max(r * 2 / img.width, r * 2 / img.height);
    const w = img.width * scale, h = img.height * scale;
    ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

function drawText(ctx, text, x, y, size, color = '#fff', align = 'center') {
  ctx.font = `bold ${size}px "${FONT_NAME}", Arial, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

export async function generateWelcomeCard({ username, group, avatar }) {
  await ensureFont();
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  gradientBg(ctx, '#1a3a6b', '#0a1a3a');
  const img = await loadAvatar(avatar);
  drawAvatar(ctx, img, 300, 310, 150);
  drawText(ctx, '¡Bienvenido/a!', 560, 150, 72, '#fff', 'left');
  drawText(ctx, username, 560, 300, 44, '#fff', 'left');
  drawText(ctx, group, 560, 380, 40, '#fff', 'left');
  drawText(ctx, 'Disfruta tu estancia en el grupo', W / 2, 780, 28, 'rgba(255,255,255,0.8)');
  return canvas.toBuffer('image/png');
}

export async function generateGoodbyeCard({ username, group, avatar }) {
  await ensureFont();
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  gradientBg(ctx, '#3a1a1a', '#1a0a0a');
  const img = await loadAvatar(avatar);
  drawAvatar(ctx, img, 300, 310, 150);
  drawText(ctx, '¡Hasta luego!', 560, 150, 72, '#fff', 'left');
  drawText(ctx, username, 560, 300, 44, '#fff', 'left');
  drawText(ctx, group, 560, 380, 40, '#fff', 'left');
  drawText(ctx, 'Gracias por tu tiempo en el grupo', W / 2, 780, 28, 'rgba(255,255,255,0.8)');
  return canvas.toBuffer('image/png');
}

export async function generateRankCard({ username, group, avatar, level, xp, maxXp }) {
  await ensureFont();
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  gradientBg(ctx, '#0a2a4a', '#041230');
  const img = await loadAvatar(avatar);
  drawAvatar(ctx, img, 372, 388, 182);
  drawText(ctx, 'Level Up!', 690, 268, 96, '#fff', 'left');
  const lv = level || 1, mx = maxXp || level * 150, x = xp || 0;
  drawText(ctx, `Lv. ${lv}`, 734, 398, 56, '#fff', 'left');
  drawText(ctx, `Lv. ${lv + 1}`, 950, 398, 56, '#fff', 'left');
  const bx = 676, by = 428, bw = 764, bh = 54;
  ctx.fillStyle = 'rgba(9,42,88,0.4)';
  ctx.fillRect(bx, by, bw, bh);
  const prog = mx > 0 ? Math.min(1, x / mx) : 0;
  ctx.fillStyle = '#8FD8FF';
  ctx.fillRect(bx, by, bw * prog, bh);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);
  drawText(ctx, `${x} / ${mx} XP`, 1440, 455, 24, '#fff', 'right');
  drawText(ctx, username, 830, 578, 36, '#fff', 'left');
  drawText(ctx, group, 830, 698, 36, '#fff', 'left');
  return canvas.toBuffer('image/png');
}
