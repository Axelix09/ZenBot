// ZenBot © Axelix09 — tarjeta de bienvenida/despedida igual a LuxInfinity.
// Mismo diseño, mismas medidas, mismas imágenes (assets/welcome) y mismas fuentes.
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

const KIND_LABEL = { welcome: 'WELCOME', goodbye: 'GOODBYE', level: 'LEVEL' };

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
    Monterrat_PLACEHOLDER: { files: ['Montserrat.ttf'], urls: [GF + 'montserrat/Montserrat%5Bwght%5D.ttf'], bold: false },
    Poppins_PLACEHOLDER: { files: ['Poppins-Regular.ttf', 'Poppins-Bold.ttf'], urls: [GF + 'poppins/Poppins-Regular.ttf', GF + 'poppins/Poppins-Bold.ttf'], bold: true },
    'Playfair Display_PLACEHOLDER': { files: ['PlayfairDisplay.ttf'], urls: [GF + 'playfairdisplay/PlayfairDisplay%5Bwght%5D.ttf'], bold: false },
    Cinzel_PLACEHOLDER: { files: ['Cinzel.ttf'], urls: [GF + 'cinzel/Cinzel%5Bwght%5D.ttf'], bold: false },
};
