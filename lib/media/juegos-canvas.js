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
  const grad = ctx.createLinearGradient(0, 0, w * 0.6, h);
  grad.addColorStop(0, '#080d1c');
  grad.addColorStop(0.45, '#0f1730');
  grad.addColorStop(1, '#1a1240');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.88, h * 0.04, 0, w * 0.88, h * 0.04, w * 0.7);
  glow.addColorStop(0, 'rgba(168,85,247,0.28)');
  glow.addColorStop(0.45, 'rgba(139,92,246,0.10)');
  glow.addColorStop(1, 'rgba(168,85,247,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const glow2 = ctx.createRadialGradient(w * 0.04, h * 0.98, 0, w * 0.04, h * 0.98, w * 0.6);
  glow2.addColorStop(0, 'rgba(34,211,238,0.20)');
  glow2.addColorStop(1, 'rgba(34,211,238,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let y = 26; y < h; y += 34) {
    for (let x = 26 + ((y / 34) % 2) * 17; x < w; x += 34) {
      ctx.beginPath();
      ctx.arc(x, y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const top = ctx.createLinearGradient(0, 0, w, 0);
  top.addColorStop(0, '#8b5cf6');
  top.addColorStop(0.45, '#22d3ee');
  top.addColorStop(1, '#3b82f6');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, w, 5);

  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 2;
  roundRect(ctx, 9, 9, w - 18, h - 18, 28);
  ctx.stroke();
}

const textoSimple = (valor, respaldo = '') => {
  const limpio = String(valor || '').replace(/[^\x20-\x7E\u00C0-\u024F]/g, '').replace(/\s+/g, ' ').trim();
  return limpio || respaldo;
};

function iconoJuego(ctx, x, y, size) {
  const cx = x + size / 2;
  const cy = y + size / 2 - 5;
  const r = size * 0.26;
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  g.addColorStop(0, '#c4b5fd');
  g.addColorStop(0.5, '#67e8f9');
  g.addColorStop(1, '#60a5fa');
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8,13,28,0.55)';
  ctx.fill();
}

function cabecera(ctx, { w, titulo, subtitulo, insignia }) {
  const x = 44;
  const y = 46;

  const iconBox = 60;
  roundRect(ctx, x, y - 8, iconBox, iconBox, 18);
  const g = ctx.createLinearGradient(x, y - 8, x + iconBox, y + iconBox - 8);
  g.addColorStop(0, 'rgba(139,92,246,0.35)');
  g.addColorStop(1, 'rgba(34,211,238,0.25)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  iconoJuego(ctx, x, y - 8, iconBox);

  const textX = x + iconBox + 20;
  ctx.fillStyle = '#f8fafc';
  ctx.font = `bold 31px ${FONT_BOLD}`;
  ctx.fillText(titulo, textX, y + 22);

  if (subtitulo) {
    ctx.fillStyle = '#7dd3fc';
    ctx.font = `bold 14px ${FONT_BOLD}`;
    ctx.fillText(subtitulo.toUpperCase(), textX, y + 44);
  }

  if (insignia) {
    const etiqueta = String(insignia).toUpperCase();
    ctx.font = `bold 14px ${FONT_BOLD}`;
    const anchoTexto = ctx.measureText(etiqueta).width;
    const padX = 14;
    const alto = 30;
    const chipW = anchoTexto + padX * 2;
    const chipX = w - 44 - chipW;
    const chipY = y + 4;
    roundRect(ctx, chipX, chipY, chipW, alto, 15);
    ctx.fillStyle = 'rgba(251,191,36,0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#fcd34d';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(etiqueta, chipX + chipW / 2, chipY + alto / 2 + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(44, y + 78);
  ctx.lineTo(w - 44, y + 78);
  ctx.stroke();
}

function barraProgreso(ctx, { x, y, w, progreso, etiqueta }) {
  const alto = 16;
  roundRect(ctx, x, y, w, alto, alto / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const avance = Math.max(0, Math.min(1, Number(progreso) || 0));
  if (avance > 0) {
    const ancho = Math.max(alto, w * avance);
    roundRect(ctx, x, y, ancho, alto, alto / 2);
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#8b5cf6');
    grad.addColorStop(0.5, '#22d3ee');
    grad.addColorStop(1, '#4ade80');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.save();
    ctx.globalAlpha = 0.35;
    roundRect(ctx, x + 3, y + 2.5, Math.max(0, ancho - 6), alto * 0.35, alto * 0.2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  if (etiqueta) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `bold 13px ${FONT_BOLD}`;
    ctx.textAlign = 'right';
    ctx.fillText(etiqueta, x + w, y - 10);
    ctx.textAlign = 'left';
  }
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
  const cell = tam <= 8 ? 66 : tam <= 10 ? 57 : 49;
  const gridW = cell * tam;
  const pad = 44;
  const panelW = 268;
  const width = pad * 2 + gridW + 34 + panelW;
  const height = Math.max(pad + 150 + gridW + 108, pad + 150 + ocultas.length * 46 + 130);

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  fondo(ctx, width, height);

  cabecera(ctx, {
    w: width,
    titulo: 'SOPA DE LETRAS',
    subtitulo: `${nivelNombre || 'MEDIO'} · ${tam}×${tam}`,
    insignia: `${encontradas.length}/${ocultas.length}`
  });

  const gridX = pad;
  const gridY = 150;
  const resaltadas = celdasEncontradas(encontradas, coordenadas);

  const marcoX = gridX - 12;
  const marcoY = gridY - 12;
  roundRect(ctx, marcoX, marcoY, gridW + 24, gridW + 24, 20);
  ctx.fillStyle = 'rgba(8,13,28,0.55)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  for (let y = 0; y < tam; y++) {
    for (let x = 0; x < tam; x++) {
      const activa = resaltadas.has(`${y},${x}`);
      const cx = gridX + x * cell;
      const cy = gridY + y * cell;
      roundRect(ctx, cx + 3, cy + 3, cell - 6, cell - 6, 11);
      if (activa) {
        const g = ctx.createLinearGradient(cx, cy, cx + cell, cy + cell);
        g.addColorStop(0, 'rgba(74,222,128,0.45)');
        g.addColorStop(1, 'rgba(34,197,94,0.22)');
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.055)';
      }
      ctx.fill();
      ctx.strokeStyle = activa ? 'rgba(134,239,172,0.9)' : 'rgba(255,255,255,0.13)';
      ctx.lineWidth = activa ? 2.2 : 1.1;
      ctx.stroke();

      ctx.fillStyle = activa ? '#ecfdf5' : '#e2e8f0';
      ctx.font = `bold ${Math.round(cell * 0.44)}px ${FONT_BOLD}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(grilla[y][x] || ''), cx + cell / 2, cy + cell / 2 + 1);
    }
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  const panelX = gridX + gridW + 46;
  roundRect(ctx, panelX - 16, gridY - 12, panelW + 16, gridW + 24, 20);
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#c084fc';
  ctx.font = `bold 14px ${FONT_BOLD}`;
  ctx.fillText('PALABRAS', panelX, gridY + 12);

  ocultas.forEach((palabra, i) => {
    const ok = encontradas.includes(palabra);
    const y = gridY + 44 + i * 44;
    roundRect(ctx, panelX, y - 24, panelW, 36, 11);
    ctx.fillStyle = ok ? 'rgba(34,197,94,0.16)' : 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = ok ? 'rgba(74,222,128,0.6)' : 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    if (ok) {
      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(panelX + 13, y - 6);
      ctx.lineTo(panelX + 19, y);
      ctx.lineTo(panelX + 29, y - 12);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(panelX + 21, y - 6, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = ok ? '#86efac' : '#e2e8f0';
    ctx.font = `bold 15px ${FONT_BOLD}`;
    ctx.fillText(palabra, panelX + 40, y);
  });

  const resumenY = gridY + gridW + 48;
  ctx.fillStyle = '#94a3b8';
  ctx.font = `16px ${FONT_REG}`;
  const faltaTxt = restantes.length ? `Faltan ${restantes.length} · Intentos ${intentos}` : `¡Completa! · Intentos ${intentos}`;
  ctx.fillText(faltaTxt, pad, resumenY);

  const monedaTxt = textoSimple(moneda, 'zencoins');
  ctx.fillStyle = '#fbbf24';
  ctx.font = `bold 16px ${FONT_BOLD}`;
  const premioTxt = premio ? `+${premio} ${monedaTxt} por palabra` : '';
  if (premioTxt) ctx.fillText(premioTxt, pad, resumenY + 30);
  if (premioCompleto) {
    ctx.fillStyle = '#4ade80';
    ctx.textAlign = 'right';
    ctx.fillText(`Bono completo +${premioCompleto} ${monedaTxt}`, width - pad, resumenY + 30);
    ctx.textAlign = 'left';
  }

  const total = ocultas.length || 1;
  barraProgreso(ctx, {
    x: pad,
    y: height - 46,
    w: width - pad * 2,
    progreso: encontradas.length / total,
    etiqueta: `${Math.round((encontradas.length / total) * 100)}%`
  });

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
  const width = 880;
  const height = 530;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  fondo(ctx, width, height);

  cabecera(ctx, {
    w: width,
    titulo: 'AHORCADO',
    subtitulo: categoria ? `Categoría · ${categoria}` : 'Adivina la palabra',
    insignia: `${vidas}/${vidasMax} vidas`
  });

  const hx = 74;
  const hy = 176;
  roundRect(ctx, hx - 30, hy - 26, 300, 340, 20);
  ctx.fillStyle = 'rgba(8,13,28,0.5)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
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

  const letras = String(palabra || '').toUpperCase().split('');
  const gap = 10;
  const inicio = 344;
  const fin = width - 44;
  const anchoNatural = letras.reduce((acc, ch) => acc + (ch === ' ' ? 28 : 58 + gap), 0) - gap;
  let boxW = 58;
  if (anchoNatural > fin - inicio) {
    const letrasVisibles = letras.filter((ch) => ch !== ' ').length || 1;
    const espacios = letras.filter((ch) => ch === ' ').length * 28;
    boxW = Math.max(26, Math.floor((fin - inicio - espacios - (letrasVisibles - 1) * gap) / letrasVisibles));
  }
  const totalW = letras.reduce((acc, ch) => acc + (ch === ' ' ? 28 : boxW + gap), 0) - gap;
  let x = inicio + Math.max(0, (fin - inicio - totalW) / 2);
  const y = 290;
  for (const ch of letras) {
    if (ch === ' ') {
      x += 28;
      continue;
    }
    const visible = descubiertas.has(ch.toLowerCase()) || descubiertas.has(ch);
    roundRect(ctx, x, y, boxW, 72, 12);
    ctx.fillStyle = visible ? 'rgba(34,197,94,0.20)' : 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = visible ? 'rgba(74,222,128,0.7)' : 'rgba(255,255,255,0.16)';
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

  const dibujarCorazon = (cx2, cy2, size, color) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    const s = size / 16;
    ctx.moveTo(cx2, cy2 + 6 * s);
    ctx.bezierCurveTo(cx2 - 10 * s, cy2 - 2 * s, cx2 - 8 * s, cy2 - 10 * s, cx2, cy2 - 4 * s);
    ctx.bezierCurveTo(cx2 + 8 * s, cy2 - 10 * s, cx2 + 10 * s, cy2 - 2 * s, cx2, cy2 + 6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  for (let i = 0; i < vidasMax; i++) {
    dibujarCorazon(370 + i * 36, 404, 24, i < vidas ? '#fb7185' : '#334155');
  }

  ctx.fillStyle = '#94a3b8';
  ctx.font = `bold 13px ${FONT_BOLD}`;
  ctx.fillText('LETRAS USADAS', 352, 452);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `16px ${FONT_REG}`;
  const usadasTxt = [...usadas].sort().map((l) => String(l).toUpperCase()).join(' ') || '—';
  ctx.fillText(usadasTxt, 352, 476);

  if (premioMax) {
    ctx.fillStyle = '#fbbf24';
    ctx.font = `bold 15px ${FONT_BOLD}`;
    ctx.textAlign = 'right';
    ctx.fillText(`Premio máximo: ${premioMax} ${textoSimple(moneda, 'zencoins')}`.trim(), width - 44, 476);
    ctx.textAlign = 'left';
  }

  barraProgreso(ctx, {
    x: 352,
    y: 492,
    w: width - 352 - 44,
    progreso: letras.length ? letras.filter((l) => l === ' ' || descubiertas.has(l.toLowerCase())).length / letras.length : 0,
    etiqueta: ''
  });

  return canvas.toBuffer('image/png');
}
