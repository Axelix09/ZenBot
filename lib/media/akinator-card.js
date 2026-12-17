import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FONT_BOLD = 'PoppinsAki';
const FONT_REG = 'PoppinsAkiReg';
let fontsReady = false;

function ensureFonts() {
  if (fontsReady) return;
  fontsReady = true;
  try {
    GlobalFonts.registerFromPath(path.join(ROOT, 'assets', 'welcome', 'fonts', 'Poppins-Bold.ttf'), FONT_BOLD);
    GlobalFonts.registerFromPath(path.join(ROOT, 'assets', 'welcome', 'fonts', 'Poppins-Regular.ttf'), FONT_REG);
  } catch {}
}

function roundRect(ctx, x, y, w, h, r) {
  const radio = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radio, y);
  ctx.arcTo(x + w, y, x + w, y + h, radio);
  ctx.arcTo(x + w, y + h, x, y + h, radio);
  ctx.arcTo(x, y + h, x, y, radio);
  ctx.arcTo(x, y, x + w, y, radio);
  ctx.closePath();
}

export async function renderAkinatorBienvenida({ progression = 0 } = {}) {
  ensureFonts();
  const width = 820;
  const height = 1100;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  // Fondo púrpura
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#190a33');
  bg.addColorStop(0.5, '#2a0f52');
  bg.addColorStop(1, '#0c0518');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const halo = ctx.createRadialGradient(width / 2, 360, 0, width / 2, 360, 520);
  halo.addColorStop(0, 'rgba(168,85,247,0.38)');
  halo.addColorStop(1, 'rgba(168,85,247,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);

  const halo2 = ctx.createRadialGradient(width / 2, 1080, 0, width / 2, 1080, 520);
  halo2.addColorStop(0, 'rgba(34,211,238,0.20)');
  halo2.addColorStop(1, 'rgba(34,211,238,0)');
  ctx.fillStyle = halo2;
  ctx.fillRect(0, 0, width, height);

  // Estrellas
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < 110; i++) {
    const x = rnd() * width;
    const y = rnd() * height * 0.86;
    const r = rnd() * 1.9 + 0.4;
    ctx.fillStyle = `rgba(255,255,255,${(0.16 + rnd() * 0.55).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Marco
  ctx.strokeStyle = 'rgba(255,214,120,0.38)';
  ctx.lineWidth = 3;
  roundRect(ctx, 18, 18, width - 36, height - 36, 36);
  ctx.stroke();

  const destello = (x, y, r, color) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.quadraticCurveTo(0, 0, 0, r);
    ctx.quadraticCurveTo(0, 0, -r, 0);
    ctx.quadraticCurveTo(0, 0, 0, -r);
    ctx.fill();
    ctx.restore();
  };

  // Humo mágico
  const humo = (pts, ancho, color, blur) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = ancho;
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(192,132,252,0.75)';
    ctx.shadowBlur = blur;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    ctx.bezierCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1], pts[3][0], pts[3][1]);
    ctx.stroke();
    ctx.restore();
  };
  humo([[186, 598], [110, 520], [215, 440], [120, 330]], 30, 'rgba(167,139,250,0.30)', 28);
  humo([[186, 598], [130, 512], [230, 430], [150, 320]], 12, 'rgba(224,231,255,0.55)', 16);
  humo([[186, 598], [250, 490], [120, 410], [205, 300]], 20, 'rgba(125,211,252,0.22)', 24);

  // Sombra en el suelo
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.filter = 'blur(10px)';
  ctx.beginPath();
  ctx.ellipse(width / 2, 806, 190, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Lámpara dorada
  const oro = ctx.createLinearGradient(0, 560, 0, 800);
  oro.addColorStop(0, '#fff6cc');
  oro.addColorStop(0.25, '#ffd76a');
  oro.addColorStop(0.6, '#e8a01a');
  oro.addColorStop(1, '#9a5b06');
  const pintarOro = (borde = '#7a4505') => {
    ctx.fillStyle = oro;
    ctx.fill();
    ctx.strokeStyle = borde;
    ctx.lineWidth = 3;
    ctx.stroke();
  };

  // Base
  ctx.beginPath();
  ctx.ellipse(width / 2, 790, 132, 22, 0, 0, Math.PI * 2);
  pintarOro();
  ctx.beginPath();
  ctx.moveTo(350, 792);
  ctx.quadraticCurveTo(360, 754, 384, 748);
  ctx.lineTo(436, 748);
  ctx.quadraticCurveTo(460, 754, 470, 792);
  ctx.closePath();
  pintarOro();

  // Asa
  ctx.beginPath();
  ctx.moveTo(514, 650);
  ctx.bezierCurveTo(628, 612, 686, 706, 538, 738);
  ctx.bezierCurveTo(610, 704, 596, 654, 524, 672);
  ctx.closePath();
  pintarOro();

  // Pico
  ctx.beginPath();
  ctx.moveTo(152, 596);
  ctx.quadraticCurveTo(228, 610, 322, 696);
  ctx.lineTo(322, 730);
  ctx.quadraticCurveTo(222, 672, 148, 614);
  ctx.closePath();
  pintarOro();
  ctx.beginPath();
  ctx.ellipse(150, 604, 17, 10, -0.45, 0, Math.PI * 2);
  pintarOro();

  // Cuerpo
  ctx.beginPath();
  ctx.moveTo(410, 628);
  ctx.bezierCurveTo(505, 628, 542, 680, 520, 722);
  ctx.bezierCurveTo(498, 766, 322, 766, 300, 722);
  ctx.bezierCurveTo(280, 680, 316, 628, 410, 628);
  ctx.closePath();
  pintarOro();

  // Tapa y pomo
  ctx.beginPath();
  ctx.moveTo(354, 634);
  ctx.bezierCurveTo(360, 594, 460, 594, 466, 634);
  ctx.closePath();
  pintarOro();
  ctx.fillStyle = oro;
  ctx.strokeStyle = '#7a4505';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.rect(402, 588, 16, 22);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(410, 576, 17, 0, Math.PI * 2);
  pintarOro();

  // Brillos de la lámpara
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(332, 676);
  ctx.quadraticCurveTo(348, 650, 382, 644);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(548, 656);
  ctx.quadraticCurveTo(598, 646, 616, 678);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(186, 604);
  ctx.quadraticCurveTo(250, 626, 300, 674);
  ctx.stroke();
  ctx.restore();

  // Destellos
  destello(238, 470, 24, '#fde68a');
  destello(612, 520, 17, '#ffffff');
  destello(540, 410, 13, '#fde68a');
  destello(660, 760, 11, '#fde68a');
  destello(190, 720, 12, '#e9d5ff');
  destello(90, 850, 9, '#ffffff');

  // Título
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const titulo = ctx.createLinearGradient(0, 110, 0, 205);
  titulo.addColorStop(0, '#fff7cc');
  titulo.addColorStop(0.45, '#ffd35c');
  titulo.addColorStop(1, '#e08a00');
  ctx.save();
  ctx.font = `bold 106px ${FONT_BOLD}`;
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(80,35,0,0.55)';
  ctx.strokeText('AKINATOR', width / 2, 208);
  ctx.shadowColor = 'rgba(168,85,247,0.8)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = titulo;
  ctx.fillText('AKINATOR', width / 2, 208);
  ctx.restore();

  ctx.fillStyle = '#d8b4fe';
  ctx.font = `bold 24px ${FONT_BOLD}`;
  ctx.fillText('E L   G E N I O   A D I V I N O', width / 2, 252);

  // Texto inferior
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 38px ${FONT_BOLD}`;
  ctx.fillText('¡PENSÁ EN UN PERSONAJE!', width / 2, 898);
  ctx.fillStyle = '#c4b5fd';
  ctx.font = `22px ${FONT_REG}`;
  ctx.fillText('Respondé con  Y · N · IDK · P · PN', width / 2, 940);

  // Barra de progreso
  const pct = Math.max(0, Math.min(100, Number(progression) || 0));
  const bx = 110;
  const by = 1000;
  const bw = width - 220;
  const bh = 22;
  roundRect(ctx, bx, by, bw, bh, 11);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fill();
  if (pct > 0) {
    roundRect(ctx, bx, by, Math.max(bh, (bw * pct) / 100), bh, 11);
    const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, '#8b5cf6');
    grad.addColorStop(1, '#06b6d4');
    ctx.fillStyle = grad;
    ctx.fill();
  }
  ctx.fillStyle = '#e9d5ff';
  ctx.font = `bold 20px ${FONT_BOLD}`;
  ctx.textAlign = 'left';
  ctx.fillText('PROGRESO', bx, by - 16);
  ctx.textAlign = 'right';
  ctx.fillText(`${pct.toFixed(1)}%`, bx + bw, by - 16);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#8b7bb8';
  ctx.font = `bold 18px ${FONT_BOLD}`;
  ctx.fillText('Z E N B O T   ·   J U E G O S', width / 2, 1062);

  try {
    return canvas.toBuffer('image/jpeg', 90);
  } catch {
    return canvas.toBuffer('image/png');
  }
}
