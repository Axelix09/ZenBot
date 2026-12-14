// ZenBot © Axelix09 — tarjeta de bienvenida/despedida igual a LuxInfinity.
// Mismo diseño, mismas medidas y mismas fuentes. Los fondos son propios de ZenBot.
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import crypto from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const WIDTH = 1600;
const HEIGHT = 900;
const TAU = Math.PI * 2;
const CACHE_TTL_MS = 60_000;
const CACHE_MAX = 16;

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
    'welcome-sky.png': ['https://www.codebuff.com/api/v1/generate-image/3cbb3c20-a056-43c8-abb8-6b2a1866b2f6.jpg'],
    'goodbye-sky.png': ['https://www.codebuff.com/api/v1/generate-image/10a769d8-ed72-49c5-b8a7-a2bc93b6f16a.jpg'],
};

const BLUE_PALETTE = {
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

const SKY_LAYOUT = {
    avatar: { x: 300, y: 310, radius: 150 },
    user: { x: 560, y: 235, w: 640, h: 92 },
    group: { x: 560, y: 355, w: 640, h: 92 },
    welcome: { x: 300, y: 490, w: 1000, h: 240 },
    description: { x: 500, y: 778, w: 620, h: 64 },
};

const TEMPLATES = {
    welcome: {
        id: 'welcome',
        brand: 'LuxInfinity',
        background: 'welcome-sky.png',
        overlay: 'rgba(10, 30, 70, 0.08)',
        palette: { ...BLUE_PALETTE },
        layout: { ...SKY_LAYOUT },
    },
    goodbye: {
        id: 'goodbye',
        brand: 'LuxInfinity',
        background: 'goodbye-sky.png',
        overlay: 'rgba(10, 24, 60, 0.10)',
        palette: { ...BLUE_PALETTE },
        layout: { ...SKY_LAYOUT },
    },
};

const CARD_TEXTS = {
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
};

const FONTS = {
    welcome: 'Great Vibes',
    username: 'Montserrat',
    group: 'Montserrat',
    description: 'Poppins',
};

const SIZES = { welcome: 146, username: 32, group: 32, description: 26 };
const BOLD = { welcome: false, username: true, group: true, description: false };
const LETTER_SPACING = { welcome: 0, username: 0, group: 0, description: 0 };
const ALIGN = { welcome: 'center', username: 'left', group: 'left', description: 'center' };

// Mismas fuentes de Google que usa LuxInfinity (bytes identicos).
const GF = 'https://raw.githubusercontent.com/google/fonts/main/ofl/';
const CATALOG = {
    'Great Vibes': { files: ['GreatVibes-Regular.ttf'], urls: [GF + 'greatvibes/GreatVibes-Regular.ttf'], bold: false },
    'Alex Brush': { files: ['AlexBrush-Regular.ttf'], urls: [GF + 'alexbrush/AlexBrush-Regular.ttf'], bold: false },
    'Dancing Script': { files: ['DancingScript.ttf'], urls: [GF + 'dancingscript/DancingScript%5Bwght%5D.ttf'], bold: false },
    Pacifico: { files: ['Pacifico-Regular.ttf'], urls: [GF + 'pacifico/Pacifico-Regular.ttf'], bold: false },
    Montserrat: { files: ['Montserrat.ttf'], urls: [GF + 'montserrat/Montserrat%5Bwght%5D.ttf'], bold: false },
    Poppins: { files: ['Poppins-Regular.ttf', 'Poppins-Bold.ttf'], urls: [GF + 'poppins/Poppins-Regular.ttf', GF + 'poppins/Poppins-Bold.ttf'], bold: true },
    'Playfair Display': { files: ['PlayfairDisplay.ttf'], urls: [GF + 'playfairdisplay/PlayfairDisplay%5Bwght%5D.ttf'], bold: false },
    Cinzel: { files: ['Cinzel.ttf'], urls: [GF + 'cinzel/Cinzel%5Bwght%5D.ttf'], bold: false },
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

function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

function cutRectPath(ctx, x, y, w, h, cut) {
    ctx.beginPath();
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w - cut, y);
    ctx.lineTo(x + w, y + cut);
    ctx.lineTo(x + w, y + h - cut);
    ctx.lineTo(x + w - cut, y + h);
    ctx.lineTo(x + cut, y + h);
    ctx.lineTo(x, y + h - cut);
    ctx.lineTo(x, y + cut);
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

function drawInfoBar(ctx, box, palette) {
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

function drawDescriptionPanel(ctx, box, palette) {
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

function drawBarContent(ctx, box, icon, options, label, value) {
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

function drawHeaderBranding(ctx, template, kind) {
    const brand = String(template.brand || 'LUXINFINITY').toUpperCase();
    const kindLabel = kind === 'goodbye' ? 'GOODBYE' : 'WELCOME';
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

function drawFooterBranding(ctx, template, kind) {
    const brand = String(template.brand || 'LUXINFINITY').toUpperCase();
    const kindLabel = kind === 'goodbye' ? 'GOODBYE' : 'WELCOME';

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

function drawSideAccent(ctx) {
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

function drawWelcomeUnderline(ctx, box, palette) {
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

async function loadBackground(file) {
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
function drawBackground(ctx, image) {
    const escala = Math.max(WIDTH / image.width, HEIGHT / image.height);
    const w = image.width * escala;
    const h = image.height * escala;
    ctx.drawImage(image, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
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
    ctx.strokeStyle = 'rgba(90, 150, 255, 0.2)';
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

// ---------- render ----------

const cache = new Map();
const inflight = new Map();

async function renderCard({ kind, username, group, avatar }) {
    const template = TEMPLATES[kind === 'goodbye' ? 'goodbye' : 'welcome'];
    const layout = template.layout;
    const palette = template.palette;
    const texts = CARD_TEXTS[kind === 'goodbye' ? 'goodbye' : 'welcome'];

    await Promise.all([
        ensureFont(FONTS.welcome),
        ensureFont(FONTS.username),
        ensureFont(FONTS.group),
        ensureFont(FONTS.description),
        ensureFont('Montserrat'),
    ]);

    const [avatarImage, background] = await Promise.all([
        loadAvatar(avatar),
        loadBackground(template.background),
    ]);

    const canvas = createCanvas(WIDTH, HEIGHT);
    const ctx = canvas.getContext('2d');

    drawBackground(ctx, background);

    if (template.overlay) {
        ctx.fillStyle = template.overlay;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    drawHeaderBranding(ctx, template, template.id);
    drawSideAccent(ctx);
    drawFooterBranding(ctx, template, template.id);

    const safeUser = cleanText(username, 64);
    const safeGroup = cleanText(group, 80);

    drawAvatar(ctx, avatarImage, layout.avatar, palette);

    drawInfoBar(ctx, layout.user, palette);
    drawBarContent(ctx, layout.user, 'user', {
        font: FONTS.username,
        size: SIZES.username,
        bold: BOLD.username,
        letterSpacing: LETTER_SPACING.username,
        labelColor: palette.label,
        valueColor: palette.username,
        iconColor: palette.label,
        align: ALIGN.username,
    }, texts.userLabel, safeUser);

    drawInfoBar(ctx, layout.group, palette);
    drawBarContent(ctx, layout.group, 'group', {
        font: FONTS.group,
        size: SIZES.group,
        bold: BOLD.group,
        letterSpacing: LETTER_SPACING.group,
        labelColor: palette.label,
        valueColor: palette.group,
        iconColor: palette.label,
        align: ALIGN.group,
    }, texts.groupLabel, safeGroup);

    ctx.save();
    ctx.shadowColor = 'rgba(4, 14, 36, 0.85)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 1;
    drawTextBlock(ctx, softenUppercase(texts.welcome, FONTS.welcome), {
        x: layout.welcome.x + 20,
        y: layout.welcome.y,
        w: layout.welcome.w - 40,
        h: layout.welcome.h,
    }, {
        font: FONTS.welcome,
        size: SIZES.welcome,
        color: palette.welcome,
        bold: BOLD.welcome,
        letterSpacing: LETTER_SPACING.welcome,
        lineHeight: 1.08,
        minSize: 24,
        maxLines: 2,
        align: ALIGN.welcome,
    });
    ctx.restore();

    drawWelcomeUnderline(ctx, layout.welcome, palette);

    drawDescriptionPanel(ctx, layout.description, palette);
    drawTextBlock(ctx, texts.description, {
        x: layout.description.x + 34,
        y: layout.description.y + 10,
        w: layout.description.w - 68,
        h: layout.description.h - 20,
    }, {
        font: FONTS.description,
        size: SIZES.description,
        color: palette.description,
        bold: BOLD.description,
        letterSpacing: LETTER_SPACING.description,
        lineHeight: 1.2,
        minSize: 12,
        maxLines: 2,
        align: ALIGN.description,
    });

    return canvas.toBuffer('image/png');
}

export async function renderWelcomeCard({ kind = 'welcome', username = '', group = '', avatar = null } = {}) {
    const key = crypto.createHash('sha256')
        .update(JSON.stringify({ kind, username, group, avatar: typeof avatar === 'string' ? avatar : '' }))
        .digest('hex');

    const hit = cache.get(key);
    if (hit && Date.now() - hit.time < CACHE_TTL_MS) return hit.buffer;
    if (hit) cache.delete(key);

    if (inflight.has(key)) return inflight.get(key);

    const promise = renderCard({ kind, username, group, avatar })
        .then((buffer) => {
            cache.set(key, { buffer, time: Date.now() });
            while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
            return buffer;
        })
        .finally(() => inflight.delete(key));

    inflight.set(key, promise);
    return promise;
}
