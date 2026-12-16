import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FONT_BOLD = 'Poppins';
const FONT_REG = 'PoppinsReg';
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

function fondo(ctx, w, h) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0b1020');
  grad.addColorStop(0.55, '#11182f');
  grad.addColorStop(1, '#1b1440');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.85, h * 0.08, 0, w * 0.85, h * 0.08, w * 0.65);
  glow.addColorStop(0, 'rgba(168,85,247,0.30)');
  glow.addColorStop(1, 'rgba(168,85,247,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const glow2 = ctx.createRadialGradient(w * 0.05, h * 0.95, 0, w * 0.05, h * 0.95, w * 0.55);
  glow2.addColorStop(0, 'rgba(34,211,238,0.22)');
  glow2.addColorStop(1, 'rgba(34,211,238,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, w, h);

  const top = ctx.createLinearGradient(0, 0, w, 0);
  top.addColorStop(0, '#8b5cf6');
  top.addColorStop(0.5, '#06b6d4');
  top.addColorStop(1, '#3b82f6');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, w, 6);

  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 2;
  roundRect(ctx, 10, 10, w - 20, h - 20, 26);
  ctx.stroke();
}

const celdasEncontradas = (encontradas = [], coordenadas = {}) => {
  const set = new Set();
  for (const palabra of encontradas) {
    const c = coordenadas[palabra];
    if (!c) continue;
    const [y1, x1] = c.inicio;
    const [y2, x2] = c.fin;
    const pasos = Math.max(Math.abs(y2 - y1), Math.abs(x2 - x1));
    const dy = Math.sign(y2 - y1);
    const dx = Math.sign(x2 - x1);
    for (let i = 0; i <= pasos; i++) set.add(`${y1 - 1 + dy * i},${x1 - 1 + dx * i}`);
  }
  return set;
};

export async function renderSopaTablero({
  grilla,
  ocultas = [],
  coordenadas = {},
  encontradas = [],
  restantes = [],
  intentos = 0,
  nivelNombre = '',
  premio = 0,
  premioCompleto = 0,
  moneda = ''
} = {}) {
  ensureFonts();
  const tam = grilla.length;
  const cell = tam <= 8 ? 64 : tam <= 10 ? 56 : 48;
  const gridW = cell * tam;
  const pad = 44;
  const panelW = 250;
  const width = pad * 2 + gridW + 28 + panelW;
  const height = Math.max(pad + 108 + gridW + 96, pad + 108 + ocultas.length * 44 + 120);

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  fondo(ctx, width, height);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `bold 34px ${FONT_BOLD}`;
  ctx.fillText('SOPA DE LETRAS', pad, 66);

  ctx.fillStyle = '#38bdf8';
  ctx.font = `bold 16px ${FONT_BOLD}`;
  ctx.fillText(`NIVEL ${nivelNombre || 'MEDIO'} · ${tam}×${tam}`, pad, 94);

  const gridX = pad;
  const gridY = 120;
  const resaltadas = celdasEncontradas(encontradas, coordenadas);

  for (let y = 0; y < tam; y++) {
    for (let x = 0; x < tam; x++) {
      const activa = resaltadas.has(`${y},${x}`);
      const cx = gridX + x * cell;
      const cy = gridY + y * cell;
      roundRect(ctx, cx + 3, cy + 3, cell - 6, cell - 6, 10);
      ctx.fillStyle = activa ? 'rgba(34,197,94,0.38)' : 'rgba(255,255,255,0.065)';
      ctx.fill();
      ctx.strokeStyle = activa ? '#4ade80' : 'rgba(255,255,255,0.16)';
      ctx.lineWidth = activa ? 2.4 : 1.2;
      ctx.stroke();

      ctx.fillStyle = activa ? '#dcfce7' : '#f1f5f9';
      ctx.font = `bold ${Math.round(cell * 0.44)}px ${FONT_BOLD}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(grilla[y][x] || ''), cx + cell / 2, cy + cell / 2 + 1);
    }
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  const panelX = gridX + gridW + 30;
  ctx.fillStyle = '#c084fc';
  ctx.font = `bold 15px ${FONT_BOLD}`;
  ctx.fillText('PALABRAS', panelX, gridY + 12);

  ocultas.forEach((palabra, i) => {
    const ok = encontradas.includes(palabra);
    const y = gridY + 42 + i * 42;
    roundRect(ctx, panelX, y - 22, panelW, 34, 10);
    ctx.fillStyle = ok ? 'rgba(34,197,94,0.18)' : 'rgba(255,255,255,0.055)';
    ctx.fill();
    ctx.strokeStyle = ok ? 'rgba(74,222,128,0.65)' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    if (ok) {
      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(panelX + 12, y - 5);
      ctx.lineTo(panelX + 18, y + 1);
      ctx.lineTo(panelX + 28, y - 11);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(panelX + 20, y - 5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = ok ? '#86efac' : '#e2e8f0';
    ctx.font = `bold 15px ${FONT_BOLD}`;
    ctx.fillText(palabra, panelX + 38, y + 1);
  });

  const resumenY = gridY + gridW + 42;
  ctx.fillStyle = '#94a3b8';
  ctx.font = `16px ${FONT_REG}`;
  const faltaTxt = restantes.length ? `Faltan ${restantes.length} · Intentos ${intentos}` : `¡Completa! · Intentos ${intentos}`;
  ctx.fillText(faltaTxt, pad, resumenY);

  ctx.fillStyle = '#fbbf24';
  ctx.font = `bold 16px ${FONT_BOLD}`;
  const premioTxt = premio ? `+${premio} ${moneda} por palabra` : '';
  if (premioTxt) ctx.fillText(premioTxt, pad, resumenY + 30);
  if (premioCompleto) {
    ctx.fillStyle = '#4ade80';
    ctx.textAlign = 'right';
    ctx.fillText(`Bono completo +${premioCompleto} ${moneda}`, width - pad, resumenY + 30);
    ctx.textAlign = 'left';
  }

  const total = ocultas.length || 1;
  const progreso = Math.min(1, encontradas.length / total);
  const barX = pad;
  const barY = height - 46;
  const barW = width - pad * 2;
  const barH = 14;
  roundRect(ctx, barX, barY, barW, barH, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fill();
  if (progreso > 0) {
    roundRect(ctx, barX, barY, Math.max(barH, barW * progreso), barH, 7);
    const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    grad.addColorStop(0, '#8b5cf6');
    grad.addColorStop(1, '#06b6d4');
    ctx.fillStyle = grad;
    ctx.fill();
  }

  return canvas.toBuffer('image/png');
}

export async function renderAhorcadoTablero({
  palabra = '',
  descubiertas = new Set(),
  usadas = new Set(),
  vidas = 6,
  vidasMax = 6,
  categoria = '',
  premioMax = 0,
  moneda = ''
} = {}) {
  ensureFonts();
  const width = 860;
  const height = 500;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  fondo(ctx, width, height);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `bold 32px ${FONT_BOLD}`;
  ctx.fillText('AHORCADO', 44, 62);

  ctx.fillStyle = '#38bdf8';
  ctx.font = `bold 15px ${FONT_BOLD}`;
  ctx.fillText(categoria ? `CATEGORÍA · ${categoria.toUpperCase()}` : 'ADIVINA LA PALABRA', 44, 90);

  // Panel de la horca
  const hx = 70;
  const hy = 140;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx, hy + 270);
  ctx.lineTo(hx + 200, hy + 270);
  ctx.moveTo(hx + 65, hy + 270);
  ctx.lineTo(hx + 65, hy + 20);
  ctx.lineTo(hx + 165, hy + 20);
  ctx.lineTo(hx + 165, hy + 62);
  ctx.stroke();

  const fallos = Math.max(0, vidasMax - vidas);
  ctx.strokeStyle = '#f87171';
  ctx.lineWidth = 6;
  const cx = hx + 165;
  const cy = hy + 95;
  const linea = (x1, y1, x2, y2) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  if (fallos >= 1) {
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (fallos >= 2) linea(cx, cy + 24, cx, cy + 118);
  if (fallos >= 3) linea(cx, cy + 52, cx - 44, cy + 86);
  if (fallos >= 4) linea(cx, cy + 52, cx + 44, cy + 86);
  if (fallos >= 5) linea(cx, cy + 118, cx - 44, cy + 176);
  if (fallos >= 6) linea(cx, cy + 118, cx + 44, cy + 176);

  // Palabra
  const letras = String(palabra || '').toUpperCase().split('');
  const gap = 10;
  const espacioMax = width - 390;
  const anchoNatural = letras.reduce((acc, ch) => acc + (ch === ' ' ? 28 : 58 + gap), 0) - gap;
  const boxW = anchoNatural > espacioMax
    ? Math.max(30, Math.floor((espacioMax - (letras.length - 1) * gap) / letras.length))
    : 58;
  const totalW = letras.reduce((acc, ch) => acc + (ch === ' ' ? 28 : boxW + gap), 0) - gap;
  let x = Math.max(330, 330 + (espacioMax - totalW) / 2);
  const y = 280;
  for (const ch of letras) {
    if (ch === ' ') {
      x += 28;
      continue;
    }
    const visible = descubiertas.has(ch.toLowerCase()) || descubiertas.has(ch);
    roundRect(ctx, x, y, boxW, 72, 12);
    ctx.fillStyle = visible ? 'rgba(34,197,94,0.20)' : 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = visible ? 'rgba(74,222,128,0.7)' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (visible) {
      ctx.fillStyle = '#f8fafc';
      ctx.font = `bold ${Math.min(36, Math.round(boxW * 0.62))}px ${FONT_BOLD}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch, x + boxW / 2, y + 37);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }
    x += boxW + gap;
  }

  // Vidas (corazones dibujados, sin depender de emojis de la fuente)
  const dibujarCorazon = (cx, cy, size, color) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    const s = size / 16;
    ctx.moveTo(cx, cy + 6 * s);
    ctx.bezierCurveTo(cx - 10 * s, cy - 2 * s, cx - 8 * s, cy - 10 * s, cx, cy - 4 * s);
    ctx.bezierCurveTo(cx + 8 * s, cy - 10 * s, cx + 10 * s, cy - 2 * s, cx, cy + 6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  for (let i = 0; i < vidasMax; i++) {
    dibujarCorazon(360 + i * 34, 398, 22, i < vidas ? '#fb7185' : '#334155');
  }

  // Letras usadas
  ctx.fillStyle = '#94a3b8';
  ctx.font = `bold 13px ${FONT_BOLD}`;
  ctx.fillText('LETRAS USADAS', 350, 446);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `16px ${FONT_REG}`;
  const usadasTxt = [...usadas].sort().map((l) => String(l).toUpperCase()).join(' ') || '—';
  ctx.fillText(usadasTxt, 350, 470);

  if (premioMax) {
    ctx.fillStyle = '#fbbf24';
    ctx.font = `bold 15px ${FONT_BOLD}`;
    ctx.textAlign = 'right';
    ctx.fillText(`Premio máximo: ${premioMax} ${moneda}`.trim(), width - 44, 470);
    ctx.textAlign = 'left';
  }

  return canvas.toBuffer('image/png');
}
