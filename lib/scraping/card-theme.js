// ZenBot © Axelix09 — tarjeta de bienvenida/despedida igual a LuxInfinity.
// Mismo diseño, mismas medidas, mismas imágenes (assets/welcome) y mismas fuentes.
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import crypto from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { getSeason } from '../runtime/season.js';

export const WIDTH = 1600;
export const HEIGHT = 900;
const TAU = Math.PI * 2;

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));

// Busca la carpeta assets/welcome subiendo desde este archivo.
function findAssetRoot(start) {
    let dir = start;
    for (let i = 0; i < 6; i += 1) {
        const candidate = join(dir, 'assets', 'welcome');
        if (existsSync(candidate)) return candidate;
        dir = dirname(dir);
    }
    return join(start, '..', '..', 'assets', 'welcome');
}

const ASSETS = findAssetRoot(MODULE_DIR);
const BACKGROUND_DIR = join(ASSETS, 'backgrounds');
const FONT_DIR = join(ASSETS, 'fonts');

// Si la imagen falta en disco, se descarga una vez desde estas URLs.
const BACKGROUND_URLS = {
    'welcome-sky.png': ['https://www.codebuff.com/api/v1/generate-image/61bf32df-632d-43d4-bfe0-42609dfb5d77.jpg'],
    'goodbye-sky.png': ['https://www.codebuff.com/api/v1/generate-image/abc40dda-7b26-489f-bbe0-0e1b1faa3e36.jpg'],
};

// Un diseño propio por tarjeta (bienvenida, despedida, nivel) y por temporada.
const WELCOME_PALETTE = {
    welcome: '#FFFFFF',
    username: '#FFFFFF',
    group: '#FFFFFF',
    description: '#EAF3FF',
    label: '#CFE2FF',
    accent: '#BFE0FF',
    glow: '#7FB4FF',
    ring: '#DDEBFF',
    panel: 'rgba(18, 48, 96, 0.55)',
    border: '#CFE6FF',
    inner: 'rgba(255, 255, 255, 0.35)',
};

const GOODBYE_PALETTE = {
    welcome: '#FFF5FB',
    username: '#FFFFFF',
    group: '#FFFFFF',
    description: '#FFE4F1',
    label: '#F3D1FF',
    accent: '#FF9ED2',
    glow: '#C084FC',
    ring: '#FFD1EC',
    panel: 'rgba(60, 18, 66, 0.55)',
    border: '#F5C2FF',
    inner: 'rgba(255, 255, 255, 0.35)',
};

const LEVEL_PALETTE = {
    welcome: '#F0FDFA',
    username: '#FFFFFF',
    group: '#FFFFFF',
    description: '#CCFBF1',
    label: '#A7F3D0',
    accent: '#5EEAD4',
    glow: '#2DD4BF',
    ring: '#99F6E4',
    panel: 'rgba(6, 48, 56, 0.62)',
    border: '#5EEAD4',
    inner: 'rgba(255, 255, 255, 0.32)',
};

const NAVIDAD_PALETTES = {
    welcome: {
        welcome: '#FFF8E7',
        username: '#FFFFFF',
        group: '#FFFFFF',
        description: '#FFEDC2',
        label: '#FFDE9E',
        accent: '#FFD166',
        glow: '#EF5350',
        ring: '#FFE08A',
        panel: 'rgba(46, 18, 26, 0.62)',
        border: '#FFD166',
        inner: 'rgba(255, 240, 200, 0.38)',
    },
    goodbye: {
        welcome: '#F0FDF4',
        username: '#FFFFFF',
        group: '#FFFFFF',
        description: '#DCFCE7',
        label: '#BBF7D0',
        accent: '#86EFAC',
        glow: '#22C55E',
        ring: '#D9F99D',
        panel: 'rgba(10, 48, 28, 0.64)',
        border: '#86EFAC',
        inner: 'rgba(220, 252, 231, 0.36)',
    },
    level: {
        welcome: '#FEFCE8',
        username: '#FFFFFF',
        group: '#FFFFFF',
        description: '#FEF3C7',
        label: '#FDE68A',
        accent: '#FDE047',
        glow: '#38BDF8',
        ring: '#FEF3C7',
        panel: 'rgba(12, 34, 66, 0.64)',
        border: '#FDE68A',
        inner: 'rgba(254, 243, 199, 0.38)',
    },
};

const HALLOWEEN_PALETTES = {
    welcome: {
        welcome: '#FFF7ED',
        username: '#FFFFFF',
        group: '#FFFFFF',
        description: '#FDE68A',
        label: '#E9D5FF',
        accent: '#FB923C',
        glow: '#A855F7',
        ring: '#FDBA74',
        panel: 'rgba(28, 12, 48, 0.66)',
        border: '#C084FC',
        inner: 'rgba(233, 213, 255, 0.34)',
    },
    goodbye: {
        welcome: '#FFFBEB',
        username: '#FFFFFF',
        group: '#FFFFFF',
        description: '#FEF3C7',
        label: '#FED7AA',
        accent: '#FACC15',
        glow: '#7C3AED',
        ring: '#FDE047',
        panel: 'rgba(34, 16, 12, 0.66)',
        border: '#FB923C',
        inner: 'rgba(254, 243, 199, 0.34)',
    },
    level: {
        welcome: '#F7FEE7',
        username: '#FFFFFF',
        group: '#FFFFFF',
        description: '#D9F99D',
        label: '#BEF264',
        accent: '#A3E635',
        glow: '#7C3AED',
        ring: '#D9F99D',
        panel: 'rgba(18, 12, 40, 0.68)',
        border: '#A3E635',
        inner: 'rgba(217, 249, 157, 0.34)',
    },
};

export const SKY_LAYOUT = {
    avatar: { x: 300, y: 310, radius: 150 },
    user: { x: 560, y: 235, w: 640, h: 92 },
    group: { x: 560, y: 355, w: 640, h: 92 },
    welcome: { x: 300, y: 490, w: 1000, h: 240 },
    description: { x: 500, y: 778, w: 620, h: 64 },
};

// Despedida: avatar a la derecha y datos a la izquierda (espejo).
export const GOODBYE_LAYOUT = {
    avatar: { x: 1300, y: 310, radius: 150 },
    user: { x: 400, y: 235, w: 640, h: 92 },
    group: { x: 400, y: 355, w: 640, h: 92 },
    welcome: { x: 300, y: 490, w: 1000, h: 240 },
    description: { x: 460, y: 778, w: 660, h: 64 },
};

// Nivel: composición vertical centrada con barra de progreso.
export const LEVEL_LAYOUT = {
    avatar: { x: 800, y: 232, radius: 132 },
    user: { x: 410, y: 520, w: 780, h: 88 },
    group: { x: 410, y: 624, w: 780, h: 88 },
    welcome: { x: 400, y: 350, w: 800, h: 150 },
    progress: { x: 410, y: 742, w: 780, h: 96 },
};

export const TEMPLATES = {
    welcome: {
        id: 'welcome',
        brand: 'LuxInfinity',
        background: 'welcome-sky.png',
        overlay: 'rgba(10, 30, 70, 0.08)',
        palette: { ...WELCOME_PALETTE },
        layout: { ...SKY_LAYOUT },
    },
    goodbye: {
        id: 'goodbye',
        brand: 'LuxInfinity',
        background: 'goodbye-sky.png',
        overlay: 'rgba(10, 24, 60, 0.10)',
        palette: { ...GOODBYE_PALETTE },
        layout: { ...GOODBYE_LAYOUT },
    },
    level: {
        id: 'level',
        brand: 'LuxInfinity',
        background: 'welcome-sky.png',
        overlay: 'rgba(4, 22, 34, 0.30)',
        palette: { ...LEVEL_PALETTE },
        layout: { ...LEVEL_LAYOUT },
    },
};

const SEASON_PALETTES = { navidad: NAVIDAD_PALETTES, halloween: HALLOWEEN_PALETTES };

const SEASON_OVERLAYS = {
    navidad: {
        welcome: 'rgba(8, 36, 24, 0.50)',
        goodbye: 'rgba(6, 32, 18, 0.52)',
        level: 'rgba(10, 28, 44, 0.52)',
    },
    halloween: {
        welcome: 'rgba(20, 8, 36, 0.58)',
        goodbye: 'rgba(28, 12, 18, 0.58)',
        level: 'rgba(16, 10, 38, 0.60)',
    },
};

export const getTemplate = (kind = 'welcome', season = getSeason()) => {
    const id = TEMPLATES[kind] ? kind : 'welcome';
    const base = TEMPLATES[id];
    const palette = SEASON_PALETTES[season]?.[id];
    if (!palette) return base;
    return {
        ...base,
        palette: { ...palette },
        overlay: SEASON_OVERLAYS[season]?.[id] || base.overlay,
        season,
    };
};

export const CARD_TEXTS = {
    welcome: {
        welcome: '¡Bienvenido/a!',
        description: 'Disfruta tu estancia en el grupo',
        userLabel: 'Usuario:',
        groupLabel: 'Grupo:',
    },
    goodbye: {
        welcome: '¡Hasta luego!',
        description: 'Gracias por tu tiempo en el grupo',
        userLabel: 'Usuario:',
        groupLabel: 'Grupo:',
    },
    level: {
        welcome: '¡Nivel!',
        description: 'Sigue subiendo de nivel',
        userLabel: 'Usuario:',
        groupLabel: 'Grupo:',
    },
};

export const getCardTexts = (kind = 'welcome', season = getSeason()) => {
    const id = CARD_TEXTS[kind] ? kind : 'welcome';
    const base = CARD_TEXTS[id];
    if (season === 'navidad') {
        if (id === 'goodbye') return { ...base, description: '¡Feliz Navidad! Gracias por tu tiempo en el grupo' };
        if (id === 'welcome') return { ...base, description: '¡Feliz Navidad y próspero Año Nuevo!' };
        return { ...base, description: '¡Feliz Navidad! Sigue subiendo de nivel' };
    }
    if (season === 'halloween') {
        if (id === 'goodbye') return { ...base, description: '¡Feliz Halloween! Gracias por tu tiempo en el grupo' };
        if (id === 'welcome') return { ...base, description: '¡Feliz Halloween! Disfruta tu estancia en el grupo' };
        return { ...base, description: '¡Feliz Halloween! Sigue subiendo de nivel' };
    }
    return base;
};

const KIND_LABEL = { welcome: 'WELCOME', goodbye: 'GOODBYE', level: 'LEVEL' };

export const FONTS = {
    welcome: 'Great Vibes',
    username: 'Montserrat',
    group: 'Montserrat',
    description: 'Poppins',
};

export const SIZES = { welcome: 146, username: 32, group: 32, description: 26 };
export const BOLD = { welcome: false, username: true, group: true, description: false };
export const LETTER_SPACING = { welcome: 0, username: 0, group: 0, description: 0 };
export const ALIGN = { welcome: 'center', username: 'left', group: 'left', description: 'center' };

// Mismas fuentes de Google que usa LuxInfinity (bytes identicos).
const GF = 'https://raw.githubusercontent.com/google/fonts/main/ofl/';
const CATALOG = {
    'Great Vibes': { files: ['GreatVibes-Regular.ttf'], urls: [GF + 'greatvibes/GreatVibes-Regular.ttf'], bold: false },
    Montserrat: { files: ['Montserrat.ttf'], urls: [GF + 'montserrat/Montserrat%5Bwght%5D.ttf'], bold: false },
    Poppins: { files: ['Poppins-Regular.ttf', 'Poppins-Bold.ttf'], urls: [GF + 'poppins/Poppins-Regular.ttf', GF + 'poppins/Poppins-Bold.ttf'], bold: true },
};

const fontTasks = new Map();

async function downloadFont(url, destino) {
    const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`la descarga falló (HTTP ${res.status})`);
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length < 10000) throw new Error('la fuente llegó incompleta');
    try {
        await mkdir(dirname(destino), { recursive: true });
        await writeFile(destino, buffer);
        return destino;
    } catch {
        const alterno = join(tmpdir(), `welcome-${destino.split('/').pop()}`);
        await writeFile(alterno, buffer);
        return alterno;
    }
}

export function ensureFont(family) {
    const nombre = CATALOG[family] ? family : 'Montserrat';
    if (fontTasks.has(nombre)) return fontTasks.get(nombre);

    const tarea = (async () => {
        const def = CATALOG[nombre];
        for (const [i, file] of def.files.entries()) {
            const ruta = join(FONT_DIR, file);
            try {
                let existe = false;
                try { existe = existsSync(ruta) && statSync(ruta).size > 10000; } catch {}
                const final = existe ? ruta : await downloadFont(def.urls[i], ruta);
                GlobalFonts.registerFromPath(final, nombre);
            } catch (err) {
                console.error(`[welcome] no pude cargar la fuente ${nombre} (${file}):`, err?.message || err);
            }
        }
        return true;
    })();

    fontTasks.set(nombre, tarea);
    return tarea;
}

export const hasBoldFace = (name) => CATALOG[name || 'Montserrat'].bold;
export const fontFamily = (name) => `"${CATALOG[name] ? name : 'Montserrat'}", "DejaVu Sans", Arial, sans-serif`;
const SCRIPT_FONTS = new Set(['Great Vibes', 'Alex Brush', 'Dancing Script', 'Pacifico']);
const isScriptFont = (name) => SCRIPT_FONTS.has(name);

// ---------- helpers de dibujo (copia de LuxInfinity) ----------

export function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

function withAlpha(hex, alpha) {
    const value = String(hex || '').replace('#', '');
    if (value.length !== 6) return `rgba(120, 180, 255, ${alpha})`;
    const r = parseInt(value.slice(0, 2), 16);
    const g = parseInt(value.slice(2, 4), 16);
    const b = parseInt(value.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function strokeGlow(ctx, palette, width = 3) {
    ctx.lineWidth = width * 4;
    ctx.strokeStyle = withAlpha(palette.border, 0.18);
    ctx.stroke();
    ctx.lineWidth = width;
    ctx.strokeStyle = palette.border;
    ctx.stroke();
}

function drawStar(ctx, cx, cy, radius, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(cx, cy - radius);
    ctx.quadraticCurveTo(cx + radius * 0.2, cy - radius * 0.2, cx + radius, cy);
    ctx.quadraticCurveTo(cx + radius * 0.2, cy + radius * 0.2, cx, cy + radius);
    ctx.quadraticCurveTo(cx - radius * 0.2, cy + radius * 0.2, cx - radius, cy);
    ctx.quadraticCurveTo(cx - radius * 0.2, cy - radius * 0.2, cx, cy - radius);
    ctx.fill();
    ctx.restore();
}

function drawUserIcon(ctx, cx, cy, size, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.16, size * 0.19, 0, TAU);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(cx, cy + size * 0.36, size * 0.36, size * 0.3, 0, Math.PI, 0, false);
    ctx.fill();
    ctx.restore();
}

function drawGroupIcon(ctx, cx, cy, size, color) {
    ctx.save();
    ctx.fillStyle = color;

    ctx.beginPath();
    ctx.arc(cx + size * 0.26, cy - size * 0.1, size * 0.13, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + size * 0.26, cy + size * 0.32, size * 0.25, size * 0.2, 0, Math.PI, 0, false);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx - size * 0.12, cy - size * 0.17, size * 0.17, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx - size * 0.12, cy + size * 0.34, size * 0.34, size * 0.26, 0, Math.PI, 0, false);
    ctx.fill();

    ctx.restore();
}

export function drawInfoBar(ctx, box, palette) {
    const radius = box.h / 2;

    ctx.save();
    roundRectPath(ctx, box.x, box.y, box.w, box.h, radius);
    ctx.fillStyle = palette.panel;
    ctx.fill();
    strokeGlow(ctx, palette, 3);

    roundRectPath(ctx, box.x + 8, box.y + 8, box.w - 16, box.h - 16, (box.h - 16) / 2);
    ctx.strokeStyle = palette.inner;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
}

export function drawDescriptionPanel(ctx, box, palette) {
    ctx.save();
    roundRectPath(ctx, box.x, box.y, box.w, box.h, box.h / 2);
    ctx.fillStyle = palette.panel;
    ctx.fill();
    strokeGlow(ctx, palette, 2.5);

    roundRectPath(ctx, box.x + 7, box.y + 7, box.w - 14, box.h - 14, (box.h - 14) / 2);
    ctx.strokeStyle = palette.inner;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    drawStar(ctx, box.x + 24, box.y + box.h / 2, 8, palette.accent);
    drawStar(ctx, box.x + box.w - 24, box.y + box.h / 2, 8, palette.accent);
}

export function drawBarContent(ctx, box, icon, options, label, value) {
    const valueSize = options.size;
    const labelSize = Math.max(11, Math.round(valueSize * 0.62));
    const iconSize = box.h * 0.5;
    const iconCx = box.x + box.h * 0.55;
    const iconCy = box.y + box.h / 2;

    if (icon === 'group') drawGroupIcon(ctx, iconCx, iconCy, iconSize, options.iconColor);
    else drawUserIcon(ctx, iconCx, iconCy, iconSize, options.iconColor);

    const textX = box.x + box.h * 0.98;
    const textW = box.w - (textX - box.x) - box.h * 0.42;
    const align = options.align || 'left';

    const minNameSize = Math.max(16, Math.round(valueSize * 0.6));
    let nameSize = valueSize;
    ctx.font = fontString(options.font, nameSize, options.bold);
    let nameW = ctx.measureText(value).width;
    while (nameSize > minNameSize && nameW > textW) {
        nameSize -= 1;
        ctx.font = fontString(options.font, nameSize, options.bold);
        nameW = ctx.measureText(value).width;
    }

    const nameText = nameW > textW ? truncateLine(ctx, value, textW) : value;

    ctx.font = fontString(options.font, labelSize, false);
    const labelText = ctx.measureText(label).width > textW ? truncateLine(ctx, label, textW) : label;

    ctx.save();
    ctx.letterSpacing = `${options.letterSpacing || 0}px`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = align === 'center' ? 'center' : align === 'right' ? 'right' : 'left';

    let startX = textX;
    if (align === 'center') startX = textX + textW / 2;
    else if (align === 'right') startX = textX + textW;

    const labelY = box.y + box.h * 0.36;
    const valueY = box.y + box.h * 0.70;

    ctx.font = fontString(options.font, labelSize, false);
    ctx.fillStyle = options.labelColor;
    ctx.fillText(labelText, startX, labelY, textW);

    ctx.font = fontString(options.font, nameSize, options.bold);
    ctx.fillStyle = options.valueColor;
    if (options.bold && !hasBoldFace(options.font)) {
        ctx.strokeStyle = options.valueColor;
        ctx.lineWidth = Math.max(0.8, nameSize * 0.026);
        ctx.lineJoin = 'round';
        ctx.strokeText(nameText, startX, valueY, textW);
    }
    ctx.fillText(nameText, startX, valueY, textW);

    ctx.restore();
}

export function drawHeaderBranding(ctx, template, kind) {
    const brand = String(template.brand || 'LUXINFINITY').toUpperCase();
    const kindLabel = KIND_LABEL[kind] || 'WELCOME';
    const text = `${brand}  ·  ${kindLabel}`;

    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = fontString('Montserrat', 22, false);
    ctx.letterSpacing = '6px';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.shadowColor = 'rgba(6, 20, 46, 0.25)';
    ctx.shadowBlur = 3;
    ctx.fillText(text, 76, 54);
    const width = ctx.measureText(text).width;

    ctx.shadowBlur = 0;
    drawStar(ctx, 50, 54, 9, 'rgba(255, 255, 255, 0.16)');

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(76 + width + 26, 54);
    ctx.lineTo(76 + width + 300, 54);
    ctx.stroke();
    ctx.restore();
}

export function drawFooterBranding(ctx, template, kind) {
    const brand = String(template.brand || 'LUXINFINITY').toUpperCase();
    const kindLabel = KIND_LABEL[kind] || 'WELCOME';

    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(6, 20, 46, 0.25)';
    ctx.shadowBlur = 3;

    ctx.font = fontString('Montserrat', 20, false);
    ctx.letterSpacing = '5px';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillText(brand, 76, HEIGHT - 74);

    ctx.font = fontString('Montserrat', 18, false);
    ctx.letterSpacing = '8px';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillText(kindLabel, 76, HEIGHT - 44);

    ctx.shadowBlur = 0;
    drawStar(ctx, 50, HEIGHT - 59, 8, 'rgba(255, 255, 255, 0.14)');
    ctx.restore();
}

export function drawSideAccent(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(WIDTH - 84, 130);
    ctx.lineTo(WIDTH - 84, 300);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(WIDTH - 84, 118, 3, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.beginPath();
    ctx.moveTo(WIDTH - 96, 130);
    ctx.lineTo(WIDTH - 72, 130);
    ctx.moveTo(WIDTH - 96, 300);
    ctx.lineTo(WIDTH - 72, 300);
    ctx.stroke();
    ctx.restore();
}

export function drawWelcomeUnderline(ctx, box, palette) {
    const cx = box.x + box.w / 2;
    const y = box.y + box.h - 6;
    const halfW = Math.min(box.w * 0.4, 380);

    ctx.save();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(6, 20, 46, 0.45)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(cx - halfW, y - 26);
    ctx.quadraticCurveTo(cx, y + 20, cx + halfW, y - 26);
    ctx.stroke();
    ctx.restore();
}

// ---------- texto (copia de LuxInfinity) ----------

const ELLIPSIS = '…';

export function softenUppercase(text, font) {
    if (typeof text !== 'string' || !isScriptFont(font)) return text;

    const letters = text.match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g) || [];
    if (letters.length < 4) return text;

    const upper = letters.filter((letter) => letter === letter.toUpperCase()).length;
    if (upper / letters.length < 0.6) return text;

    return text.replace(/[^\s]+/g, (word) => {
        const core = word.replace(/[^\p{L}]/gu, '');
        if (core.length <= 3) return word;
        return word.replace(/\p{L}+/gu, (run) => run[0].toUpperCase() + run.slice(1).toLowerCase());
    });
}

export function fontString(font, size, bold = false) {
    const weight = bold && hasBoldFace(font) ? '700' : '400';
    return `${weight} ${Math.round(size)}px ${fontFamily(font)}`;
}

function applyFont(ctx, options, size) {
    ctx.font = fontString(options.font, size, options.bold);
    ctx.letterSpacing = `${Number(options.letterSpacing) || 0}px`;
}

function wrapParagraph(ctx, text, maxWidth) {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length === 0) return [''];

    const lines = [];
    let line = '';

    for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (!line || ctx.measureText(candidate).width <= maxWidth) {
            line = candidate;
        } else {
            lines.push(line);
            line = word;
        }
    }

    if (line) lines.push(line);
    return lines;
}

function measureBlock(ctx, text, options, size) {
    const paragraphs = String(text).split('\n');
    const lines = paragraphs.flatMap((paragraph) => wrapParagraph(ctx, paragraph, options.maxWidth));
    const lineHeight = size * (options.lineHeight || 1.16);
    const width = lines.reduce((max, line) => Math.max(max, ctx.measureText(line).width), 0);
    const height = (lines.length - 1) * lineHeight + size;

    return { lines, width, height, lineHeight };
}

export function layoutText(ctx, text, options) {
    const minSize = Math.max(8, options.minSize || 12);
    const maxSize = Math.max(minSize, options.size || 48);
    let best = null;

    let low = minSize;
    let high = maxSize;

    while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        applyFont(ctx, options, mid);
        const block = measureBlock(ctx, text, options, mid);

        if (block.lines.length <= options.maxLines && block.width <= options.maxWidth + 1 && block.height <= options.maxHeight) {
            best = { ...block, size: mid };
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }

    if (best) return { ...best, truncated: false };

    applyFont(ctx, options, minSize);
    const block = measureBlock(ctx, text, options, minSize);
    let lines = block.lines;

    if (lines.length > options.maxLines) {
        lines = lines.slice(0, options.maxLines);
        lines[lines.length - 1] = `${lines[lines.length - 1]}${ELLIPSIS}`;
    }

    lines = lines.map((line) => truncateLine(ctx, line, options.maxWidth));

    return {
        lines,
        width: lines.reduce((max, line) => Math.max(max, ctx.measureText(line).width), 0),
        height: (lines.length - 1) * block.lineHeight + minSize,
        lineHeight: block.lineHeight,
        size: minSize,
        truncated: true,
    };
}

export function truncateLine(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;

    let value = text;
    while (value.length > 1 && ctx.measureText(`${value}${ELLIPSIS}`).width > maxWidth) {
        value = value.slice(0, -1).trimEnd();
    }

    return `${value}${ELLIPSIS}`;
}

const alignX = (box, align) => {
    if (align === 'left') return box.x;
    if (align === 'right') return box.x + box.w;
    return box.x + box.w / 2;
};

export function drawTextBlock(ctx, text, box, options) {
    if (!text) return { size: 0, lines: 0 };

    const layout = layoutText(ctx, text, {
        ...options,
        maxWidth: box.w,
        maxHeight: box.h,
    });

    const startY = box.y + (box.h - layout.height) / 2 + layout.size / 2;
    const x = alignX(box, options.align || 'center');

    ctx.save();
    applyFont(ctx, options, layout.size);
    ctx.textAlign = options.align === 'left' ? 'left' : options.align === 'right' ? 'right' : 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = options.color;

    if (options.bold && !hasBoldFace(options.font)) {
        ctx.strokeStyle = options.color;
        ctx.lineWidth = Math.max(0.8, layout.size * 0.026);
        ctx.lineJoin = 'round';
    }

    layout.lines.forEach((line, index) => {
        const y = startY + index * layout.lineHeight;
        if (options.bold && !hasBoldFace(options.font)) ctx.strokeText(line, x, y);
        ctx.fillText(line, x, y);
    });

    ctx.restore();

    return { size: layout.size, lines: layout.lines.length, truncated: layout.truncated };
}

// ---------- imagen de fondo / avatar ----------

const MAX_REMOTE_BYTES = 8 * 1024 * 1024;
const backgroundCache = new Map();

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function downloadBackground(file, urls) {
    for (const url of urls) {
        try {
            const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
            if (!res.ok) continue;

            const buffer = Buffer.from(await res.arrayBuffer());
            if (buffer.length < 50000 || buffer.length > MAX_REMOTE_BYTES) continue;

            const esPng = buffer.subarray(0, 8).equals(PNG_MAGIC);
            const esJpg = buffer[0] === 0xff && buffer[1] === 0xd8;
            if (!esPng && !esJpg) continue;

            try {
                await mkdir(BACKGROUND_DIR, { recursive: true });
                const destino = join(BACKGROUND_DIR, file);
                await writeFile(destino, buffer);
                return destino;
            } catch {
                const alterno = join(tmpdir(), `welcome-${file}`);
                await writeFile(alterno, buffer);
                return alterno;
            }
        } catch {}
    }

    return null;
}

export async function loadBackground(file) {
    if (backgroundCache.has(file)) return backgroundCache.get(file);

    let ruta = join(BACKGROUND_DIR, file);

    if (!existsSync(ruta)) {
        // Permite alojar las imágenes aparte (por ejemplo en el panel) sin tocar el código.
        const base = process.env.WELCOME_ASSETS_URL;
        const propias = BACKGROUND_URLS[file] || [];
        const urls = base ? [`${base.replace(/\/+$/, '')}/${file}`, ...propias] : propias;
        const descargada = await downloadBackground(file, urls);
        if (descargada) ruta = descargada;
    }

    if (!existsSync(ruta)) {
        throw new Error(`falta la imagen ${file} y no se pudo descargar`);
    }

    const image = await loadImage(ruta);
    backgroundCache.set(file, image);
    return image;
}

// Recorta el fondo para llenar 1600x900 sin deformarlo.
export function drawBackground(ctx, image) {
    const escala = Math.max(WIDTH / image.width, HEIGHT / image.height);
    const w = image.width * escala;
    const h = image.height * escala;
    ctx.drawImage(image, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
}

const seededRandom = (seed) => () => {
    seed |= 0;
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function drawSnowflake(ctx, x, y, r, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = `rgba(232, 246, 255, ${alpha})`;
    ctx.lineWidth = Math.max(1, r * 0.16);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i += 1) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -r);
        ctx.moveTo(0, -r * 0.6);
        ctx.lineTo(-r * 0.28, -r * 0.86);
        ctx.moveTo(0, -r * 0.6);
        ctx.lineTo(r * 0.28, -r * 0.86);
        ctx.stroke();
    }
    ctx.restore();
}

function drawGift(ctx, x, y, w, h, boxColor, ribbonColor) {
    ctx.save();
    ctx.fillStyle = boxColor;
    roundRectPath(ctx, x, y + h * 0.2, w, h * 0.8, 10);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    roundRectPath(ctx, x, y + h * 0.2, w, h * 0.16, 10);
    ctx.fill();
    ctx.fillStyle = boxColor;
    roundRectPath(ctx, x - w * 0.06, y, w * 1.12, h * 0.23, 8);
    ctx.fill();
    ctx.fillStyle = ribbonColor;
    ctx.fillRect(x + w * 0.43, y, w * 0.14, h);
    ctx.fillRect(x, y + h * 0.52, w, h * 0.11);
    ctx.strokeStyle = ribbonColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(x + w * 0.36, y - 4, w * 0.17, h * 0.10, -0.35, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x + w * 0.64, y - 4, w * 0.17, h * 0.10, 0.35, 0, TAU);
    ctx.stroke();
    ctx.restore();
}

function drawChristmasTree(ctx, cx, baseY, height) {
    ctx.save();
    ctx.fillStyle = '#5B3A1E';
    roundRectPath(ctx, cx - height * 0.06, baseY - height * 0.14, height * 0.12, height * 0.16, 5);
    ctx.fill();

    const layers = [
        { y: baseY - height * 0.08, w: height * 0.58, h: height * 0.36, color: '#14532D' },
        { y: baseY - height * 0.36, w: height * 0.46, h: height * 0.32, color: '#166534' },
        { y: baseY - height * 0.62, w: height * 0.34, h: height * 0.28, color: '#15803D' },
    ];
    for (const layer of layers) {
        ctx.fillStyle = layer.color;
        ctx.beginPath();
        ctx.moveTo(cx, layer.y - layer.h);
        ctx.lineTo(cx + layer.w / 2, layer.y);
        ctx.quadraticCurveTo(cx, layer.y - layer.h * 0.16, cx - layer.w / 2, layer.y);
        ctx.closePath();
        ctx.fill();
    }

    const ornaments = [
        [-0.14, 0.12, '#EF4444'], [0.12, 0.16, '#FACC15'], [-0.08, 0.32, '#FACC15'],
        [0.10, 0.4, '#EF4444'], [0.0, 0.52, '#38BDF8'], [-0.07, 0.68, '#EF4444'],
    ];
    for (const [ox, oy, color] of ornaments) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(cx + height * ox, baseY - height * oy, height * 0.028, 0, TAU);
        ctx.fill();
    }

    drawStar(ctx, cx, baseY - height * 0.93, height * 0.055, '#FFD166');
    ctx.fillStyle = 'rgba(232, 246, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - height * 0.05, height * 0.2, height * 0.035, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
}

function drawBat(ctx, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-size * 0.5, -size * 0.7, -size, -size * 0.1);
    ctx.quadraticCurveTo(-size * 0.6, 0, -size * 0.35, size * 0.45);
    ctx.quadraticCurveTo(-size * 0.15, size * 0.1, 0, size * 0.35);
    ctx.quadraticCurveTo(size * 0.15, size * 0.1, size * 0.35, size * 0.45);
    ctx.quadraticCurveTo(size * 0.6, 0, size, -size * 0.1);
    ctx.quadraticCurveTo(size * 0.5, -size * 0.7, 0, 0);
    ctx.fill();
    ctx.restore();
}

function drawPumpkin(ctx, x, y, w, h, body, glow) {
    ctx.save();
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(x, y, w / 2, h / 2, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.beginPath();
    ctx.ellipse(x - w * 0.16, y, w * 0.1, h * 0.46, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + w * 0.16, y, w * 0.1, h * 0.46, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3F6212';
    roundRectPath(ctx, x - w * 0.06, y - h * 0.62, w * 0.12, h * 0.2, 4);
    ctx.fill();
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.26, y - h * 0.1);
    ctx.lineTo(x - w * 0.08, y - h * 0.1);
    ctx.lineTo(x - w * 0.17, y + h * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.26, y - h * 0.1);
    ctx.lineTo(x + w * 0.08, y - h * 0.1);
    ctx.lineTo(x + w * 0.17, y + h * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - w * 0.22, y + h * 0.18);
    ctx.lineTo(x - w * 0.1, y + h * 0.12);
    ctx.lineTo(x, y + h * 0.22);
    ctx.lineTo(x + w * 0.1, y + h * 0.12);
    ctx.lineTo(x + w * 0.22, y + h * 0.18);
    ctx.lineTo(x + w * 0.1, y + h * 0.3);
    ctx.lineTo(x - w * 0.1, y + h * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function drawWeb(ctx, x, y, size, flipX, flipY, color) {
    ctx.save();
    ctx.translate(flipX ? WIDTH - x : x, flipY ? HEIGHT - y : y);
    ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    const angles = [0, Math.PI / 8, Math.PI / 4, (3 * Math.PI) / 8, Math.PI / 2];
    for (const a of angles) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * size, Math.sin(a) * size);
        ctx.stroke();
    }
    for (let r = size * 0.28; r <= size; r += size * 0.24) {
        ctx.beginPath();
        angles.forEach((a, i) => {
            const px = Math.cos(a) * r;
            const py = Math.sin(a) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        });
        ctx.stroke();
    }
    ctx.restore();
}

function drawNormalBackdrop(ctx, kind = 'welcome') {
    ctx.save();
    if (kind === 'goodbye') {
        // Despedida: brillo cálido inferior, marco fino y destellos.
        const grad = ctx.createLinearGradient(0, HEIGHT * 0.45, 0, HEIGHT);
        grad.addColorStop(0, 'rgba(255, 158, 210, 0)');
        grad.addColorStop(1, 'rgba(255, 158, 210, 0.28)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, HEIGHT * 0.45, WIDTH, HEIGHT * 0.55);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
        ctx.lineWidth = 2;
        roundRectPath(ctx, 22, 22, WIDTH - 44, HEIGHT - 44, 34);
        ctx.stroke();
        const random = seededRandom(909);
        for (let i = 0; i < 46; i += 1) {
            const x = random() * WIDTH;
            const y = random() * HEIGHT;
            drawStar(ctx, x, y, 2 + random() * 5, `rgba(255, 228, 246, ${0.10 + random() * 0.25})`);
        }
    } else if (kind === 'level') {
        // Nivel: rejilla técnica, anillos y esquinas marcadas.
        ctx.strokeStyle = 'rgba(94, 234, 212, 0.10)';
        ctx.lineWidth = 1;
        for (let x = 80; x < WIDTH; x += 80) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, HEIGHT);
            ctx.stroke();
        }
        for (let y = 60; y < HEIGHT; y += 80) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(WIDTH, y);
            ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(94, 234, 212, 0.22)';
        ctx.lineWidth = 2;
        for (const r of [230, 330, 430]) {
            ctx.beginPath();
            ctx.arc(WIDTH / 2, 232, r, 0, TAU);
            ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(153, 246, 228, 0.5)';
        ctx.lineWidth = 3;
        for (const [x, y, sx, sy] of [[30, 30, 1, 1], [WIDTH - 30, 30, -1, 1], [30, HEIGHT - 30, 1, -1], [WIDTH - 30, HEIGHT - 30, -1, -1]]) {
            ctx.beginPath();
            ctx.moveTo(x, y + 46 * sy);
            ctx.lineTo(x, y);
            ctx.lineTo(x + 46 * sx, y);
            ctx.stroke();
        }
    } else {
        // Bienvenida: bokeh suave y haz de luz diagonal.
        const random = seededRandom(424);
        for (let i = 0; i < 26; i += 1) {
            const x = random() * WIDTH;
            const y = random() * HEIGHT;
            const r = 18 + random() * 70;
            ctx.fillStyle = `rgba(191, 224, 255, ${0.04 + random() * 0.08})`;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, TAU);
            ctx.fill();
        }
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 2;
        roundRectPath(ctx, 24, 24, WIDTH - 48, HEIGHT - 48, 30);
        ctx.stroke();
        const beam = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
        beam.addColorStop(0, 'rgba(255, 255, 255, 0.10)');
        beam.addColorStop(0.4, 'rgba(191, 224, 255, 0.02)');
        beam.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = beam;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
    ctx.restore();
}

function drawHalloweenBackdrop(ctx, kind = 'welcome') {
    const random = seededRandom(1031);
    const mirrored = kind === 'goodbye';
    const mx = (x) => (mirrored ? WIDTH - x : x);
    ctx.save();

    // Niebla inferior.
    const fog = ctx.createLinearGradient(0, HEIGHT * 0.55, 0, HEIGHT);
    fog.addColorStop(0, 'rgba(88, 28, 135, 0)');
    fog.addColorStop(1, 'rgba(88, 28, 135, 0.45)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, HEIGHT * 0.55, WIDTH, HEIGHT * 0.45);

    // Marco morado con brillo naranja.
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.55)';
    ctx.lineWidth = 3;
    roundRectPath(ctx, 18, 18, WIDTH - 36, HEIGHT - 36, 26);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.22)';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, 28, 28, WIDTH - 56, HEIGHT - 56, 20);
    ctx.stroke();

    // Luna llena.
    const moonX = kind === 'level' ? 200 : mx(1430);
    const moonY = kind === 'level' ? 180 : 170;
    const moonGlow = ctx.createRadialGradient(moonX, moonY, 20, moonX, moonY, 150);
    moonGlow.addColorStop(0, 'rgba(253, 230, 138, 0.35)');
    moonGlow.addColorStop(1, 'rgba(253, 230, 138, 0)');
    ctx.fillStyle = moonGlow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 150, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(253, 230, 138, 0.88)';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 62, 0, TAU);
    ctx.fill();
    if (kind === 'level') {
        ctx.beginPath();
        ctx.arc(1410, 160, 46, 0, TAU);
        ctx.fill();
    }

    // Telarañas en las esquinas superiores.
    drawWeb(ctx, 0, 0, 190, false, false, 'rgba(233, 213, 255, 0.35)');
    drawWeb(ctx, 0, 0, 190, true, false, 'rgba(233, 213, 255, 0.35)');

    // Murciélagos.
    for (let i = 0; i < 7; i += 1) {
        const x = 120 + random() * (WIDTH - 240);
        const y = 90 + random() * 330;
        drawBat(ctx, x, y, 16 + random() * 18, 'rgba(24, 12, 40, 0.72)');
    }

    // Calabazas.
    const body = kind === 'goodbye' ? '#F97316' : '#EA580C';
    const glow = 'rgba(250, 204, 21, 0.92)';
    if (kind === 'level') {
        drawPumpkin(ctx, 230, 800, 104, 86, '#C2410C', glow);
        drawPumpkin(ctx, 1370, 800, 104, 86, '#C2410C', glow);
    } else {
        drawPumpkin(ctx, 120, 790, 120, 104, body, glow);
        drawPumpkin(ctx, 1540, 800, 150, 128, body, glow);
    }

    // Chispas naranjas.
    for (let i = 0; i < 30; i += 1) {
        const x = random() * WIDTH;
        const y = random() * HEIGHT;
        drawStar(ctx, x, y, 2 + random() * 4, `rgba(251, 146, 60, ${0.12 + random() * 0.25})`);
    }
    ctx.restore();
}

export function drawSeasonBackdrop(ctx, season = getSeason(), kind = 'welcome') {
    if (season === 'halloween') return drawHalloweenBackdrop(ctx, kind);
    if (season !== 'navidad') return drawNormalBackdrop(ctx, kind);

    const random = seededRandom(1225);

    ctx.save();
    // Marco dorado y halo cálido.
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
    ctx.lineWidth = 3;
    roundRectPath(ctx, 18, 18, WIDTH - 36, HEIGHT - 36, 26);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, 28, 28, WIDTH - 56, HEIGHT - 56, 20);
    ctx.stroke();

    // Copos de nieve repartidos por todo el fondo.
    for (let i = 0; i < 64; i += 1) {
        const x = random() * WIDTH;
        const y = 40 + random() * (HEIGHT - 80);
        const r = 3 + random() * 7;
        drawSnowflake(ctx, x, y, r, 0.08 + random() * 0.22);
    }

    // Nieve en el suelo.
    ctx.fillStyle = 'rgba(232, 246, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    ctx.lineTo(0, HEIGHT - 62);
    ctx.bezierCurveTo(260, HEIGHT - 108, 430, HEIGHT - 50, 720, HEIGHT - 82);
    ctx.bezierCurveTo(980, HEIGHT - 112, 1240, HEIGHT - 52, WIDTH, HEIGHT - 96);
    ctx.lineTo(WIDTH, HEIGHT);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    ctx.lineTo(0, HEIGHT - 34);
    ctx.bezierCurveTo(320, HEIGHT - 70, 520, HEIGHT - 22, 800, HEIGHT - 46);
    ctx.bezierCurveTo(1100, HEIGHT - 72, 1350, HEIGHT - 26, WIDTH, HEIGHT - 56);
    ctx.lineTo(WIDTH, HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Guirnalda de luces en el borde superior.
    const bulbColors = ['#EF4444', '#FFD166', '#22C55E', '#38BDF8', '#F97316'];
    ctx.strokeStyle = 'rgba(20, 60, 38, 0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 16; i += 1) {
        const x = (WIDTH / 16) * i;
        const y = 22 + Math.abs(Math.sin(i * 0.9)) * 9;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.stroke();
    for (let i = 0; i <= 16; i += 1) {
        const x = (WIDTH / 16) * i;
        const y = 22 + Math.abs(Math.sin(i * 0.9)) * 9 + 10;
        const color = bulbColors[i % bulbColors.length];
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, 6.5, 0, TAU);
        ctx.fill();
        ctx.restore();
    }

    // Regalos y árbol de Navidad: a la derecha en bienvenida y espejados en despedida.
    const mirrored = kind === 'goodbye';
    const gx = (x, w) => (mirrored ? WIDTH - x - w : x);
    drawGift(ctx, gx(92, 118), 670, 118, 122, '#B91C1C', '#FFD166');
    drawGift(ctx, gx(188, 78), 724, 78, 86, '#166534', '#F8FAFC');
    drawChristmasTree(ctx, mirrored ? WIDTH - 1432 : 1432, 808, kind === 'level' ? 250 : 286);
    drawGift(ctx, gx(1308, 72), 748, 72, 70, '#B91C1C', '#FFD166');

    // Estrellas doradas cerca del borde.
    for (const [x, y, r] of [[70, 150, 10], [1510, 390, 9], [1520, 520, 7], [255, 592, 8], [1370, 90, 8]]) {
        drawStar(ctx, x, y, r, 'rgba(255, 214, 102, 0.72)');
    }
    ctx.restore();
}

function decodeDataUri(source, maxBytes) {
    const comma = source.indexOf(',');
    if (comma === -1) return null;

    const buffer = Buffer.from(source.slice(comma + 1), 'base64');
    return buffer.length > 0 && buffer.length <= maxBytes ? buffer : null;
}

export async function loadAvatar(source) {
    if (!source) return null;

    try {
        let buffer = null;
        if (Buffer.isBuffer(source)) buffer = source;
        else if (source instanceof Uint8Array) buffer = Buffer.from(source);
        else if (typeof source === 'string' && source.startsWith('data:')) buffer = decodeDataUri(source, MAX_REMOTE_BYTES);
        else if (typeof source === 'string' && /^https?:\/\//i.test(source)) {
            const res = await fetch(source, {
                headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'image/*' },
                signal: AbortSignal.timeout(8000),
            });
            if (!res.ok) return null;
            const type = res.headers.get('content-type') || '';
            if (!/^image\//i.test(type)) return null;
            const data = Buffer.from(await res.arrayBuffer());
            if (data.length === 0 || data.length > MAX_REMOTE_BYTES) return null;
            buffer = data;
        }

        if (!buffer || buffer.length === 0) return null;
        return await loadImage(buffer);
    } catch {
        return null;
    }
}

function drawCover(ctx, image, dx, dy, dw, dh) {
    const scale = Math.max(dw / image.width, dh / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    ctx.drawImage(image, dx + (dw - width) / 2, dy + (dh - height) / 2, width, height);
}

function drawPlaceholder(ctx, cx, cy, radius) {
    ctx.fillStyle = 'rgba(160, 196, 255, 0.55)';

    ctx.beginPath();
    ctx.arc(cx, cy - radius * 0.22, radius * 0.27, 0, TAU);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(cx, cy + radius * 0.62, radius * 0.5, radius * 0.42, 0, Math.PI, 0, false);
    ctx.fill();
}

export function drawAvatar(ctx, image, { x, y, radius }, palette) {
    const inner = radius - 12;

    ctx.lineWidth = 22;
    ctx.strokeStyle = withAlpha(palette.glow || '#5A96FF', 0.2);
    ctx.beginPath();
    ctx.arc(x, y, radius - 4, 0, TAU);
    ctx.stroke();

    ctx.lineWidth = 8;
    ctx.strokeStyle = palette.ring;
    ctx.beginPath();
    ctx.arc(x, y, radius - 4, 0, TAU);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, inner, 0, TAU);
    ctx.clip();
    ctx.fillStyle = 'rgba(4, 12, 32, 0.92)';
    ctx.fillRect(x - inner, y - inner, inner * 2, inner * 2);
    if (image) drawCover(ctx, image, x - inner, y - inner, inner * 2, inner * 2);
    else drawPlaceholder(ctx, x, y, inner);
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, inner - 1, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = palette.inner;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, radius + 6, 0, TAU);
    ctx.stroke();
}

// ---------- limpieza de texto (copia de LuxInfinity) ----------

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const LOOKALIKES = {
    'ᴀ': 'a', 'ʙ': 'b', 'ᴄ': 'c', 'ᴅ': 'd', 'ᴇ': 'e', 'ꜰ': 'f', 'ɢ': 'g', 'ʜ': 'h',
    'ɪ': 'i', 'ᴊ': 'j', 'ᴋ': 'k', 'ʟ': 'l', 'ᴍ': 'm', 'ɴ': 'n', 'ᴏ': 'o', 'ǫ': 'q',
    'ʀ': 'r', 'ꜱ': 's', 'ᴛ': 't', 'ᴜ': 'u', 'ᴠ': 'v', 'ᴡ': 'w', 'ʏ': 'y', 'ᴢ': 'z', 'ᴘ': 'p',
    'ᵃ': 'a', 'ᵇ': 'b', 'ᶜ': 'c', 'ᵈ': 'd', 'ᵉ': 'e', 'ᶠ': 'f', 'ᵍ': 'g', 'ʰ': 'h',
    'ⁱ': 'i', 'ʲ': 'j', 'ᵏ': 'k', 'ˡ': 'l', 'ᵐ': 'm', 'ⁿ': 'n', 'ᵒ': 'o', 'ᵖ': 'p',
    'ʳ': 'r', 'ˢ': 's', 'ᵗ': 't', 'ᵘ': 'u', 'ᵛ': 'v', 'ʷ': 'w', 'ˣ': 'x', 'ʸ': 'y',
    'ᶻ': 'z', '₮': 'T', '₲': 'G', '₴': 'S', '₦': 'N', '₩': 'W', '₡': 'C', '₭': 'K',
    '₱': 'P', '₽': 'P', '₸': 'T', '₺': 'L', '₼': 'M', '₤': 'L', '₫': 'd', '₯': 'D',
    'ı': 'i', 'ȷ': 'j', 'ɑ': 'a', 'ɡ': 'g', 'ɾ': 'r', 'ʋ': 'v',
    'Ɇ': 'E', 'ɇ': 'e', 'Ⱥ': 'A', 'Ȼ': 'C', 'Đ': 'D', 'đ': 'd', 'Ħ': 'H', 'ħ': 'h',
    'Ɨ': 'I', 'ɨ': 'i', 'Ƚ': 'L', 'ƚ': 'l', 'Ɍ': 'R', 'ɍ': 'r', 'Ŧ': 'T', 'ŧ': 't',
    'Ʉ': 'U', 'ʉ': 'u', 'Ɏ': 'Y', 'ɏ': 'y', 'Ƶ': 'Z', 'ƶ': 'z', 'Ƀ': 'B', 'ƀ': 'b',
};

const SAFE_CHAR = /[\sA-Za-z0-9À-ÖØ-öø-ÿĀ-ſ\u1E00-\u1EFF!?.,;:'"¡¿()\[\]{}\/\\|\-–—_+*&%$€£@#~^<>=°·…•«»]/;

export function safeDisplayText(value) {
    if (typeof value !== 'string') return value;

    let out = '';
    for (const char of value.normalize('NFKC')) {
        if (Object.hasOwn(LOOKALIKES, char)) {
            out += LOOKALIKES[char];
            continue;
        }
        if (SAFE_CHAR.test(char)) {
            out += char;
            continue;
        }

        const base = char.normalize('NFD').replace(/\p{M}/gu, '');
        if (/^[A-Za-z0-9]$/.test(base)) out += base;
    }

    return out.normalize('NFC');
}

export function cleanText(value, max = 200) {
    if (value == null) return '';
    const out = safeDisplayText(String(value))
        .replace(CONTROL_CHARS, '')
        .replace(/\r\n?/g, '\n')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

    return out.length > max ? out.slice(0, max) : out;
}
