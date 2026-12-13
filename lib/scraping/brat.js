import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import gifencPkg from 'gifenc';
import { fileURLToPath } from 'node:url';

const { GIFEncoder, quantize, applyPalette } = gifencPkg;

const THEMES = {
    green:  { bg: '#8ace00', text: '#000000' },
    white:  { bg: '#ffffff', text: '#000000' },
    black:  { bg: '#000000', text: '#ffffff' },
    pink:   { bg: '#fe76c0', text: '#000000' },
    blue:   { bg: '#4ac7f5', text: '#000000' },
    red:    { bg: '#ff4444', text: '#ffffff' },
    yellow: { bg: '#ffe94a', text: '#000000' },
    purple: { bg: '#b46fec', text: '#ffffff' },
    orange: { bg: '#ff8c00', text: '#000000' },
    gray:   { bg: '#888888', text: '#ffffff' },
};

const SIZE     = 1000;
const PADDING  = Math.round(SIZE * 0.06);
const SQUEEZE  = 0.82;
const LINE_H   = 1.2;
const BLUR     = SIZE * 0.0042;
const MAX_FONT = SIZE * 0.6;
const MIN_FONT = 10;

const VIDEO_SIZE       = 600;
const VIDEO_WORD_DELAY = 420;
const VIDEO_HOLD_DELAY = 1800;
const VIDEO_MAX_STEPS  = 16;

const FONT_NAME  = 'BratSans';
const FONT_STACK = `"${FONT_NAME}", Arial, "Liberation Sans", sans-serif`;
const FONT_PATH  = fileURLToPath(new URL('../../public/fonts/Arimo-Bold.ttf', import.meta.url));

const emojiCache = new Map();
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });

let fontLoaded = false;

function ensureFont() {
    if (fontLoaded) return;
    try {
        GlobalFonts.registerFromPath(FONT_PATH, FONT_NAME);
        fontLoaded = true;
    } catch (err) {
        console.error('Brat font load failure, using fallback:', err.message);
    }
}

function getGraphemes(text) {
    return [...segmenter.segment(text)].map(s => s.segment);
}

function isEmoji(char) {
    return /\p{Extended_Pictographic}|\p{Regional_Indicator}|[#*0-9]\uFE0F?\u20E3/u.test(char);
}

function getEmojiHex(emojiStr) {
    return [...emojiStr].map(char => char.codePointAt(0).toString(16)).join('-');
}

async function getEmojiImage(emojiStr) {
    const hex = getEmojiHex(emojiStr);
    if (emojiCache.has(hex)) return emojiCache.get(hex);

    try {
        const url = `https://cdnjs.cloudflare.com/ajax/libs/twemoji/14.0.2/72x72/${hex}.png`;
        const img = await loadImage(url);
        emojiCache.set(hex, img);
        return img;
    } catch (err) {
        return null;
    }
}

function tokenizeWord(word) {
    const tokens = [];
    for (const char of getGraphemes(word)) {
        if (isEmoji(char)) {
            tokens.push({ type: 'emoji', value: char });
        } else {
            const last = tokens[tokens.length - 1];
            if (last && last.type === 'text') last.value += char;
            else tokens.push({ type: 'text', value: char });
        }
    }
    return tokens;
}

function measureToken(ctx, token, fontSize) {
    if (token.type === 'emoji') return fontSize * 0.95;
    ctx.font = `${fontSize}px ${FONT_STACK}`;
    return ctx.measureText(token.value).width * SQUEEZE;
}

function measureWord(ctx, word, fontSize) {
    return word.tokens.reduce((acc, token) => acc + measureToken(ctx, token, fontSize), 0);
}

function splitWord(ctx, word, maxW, fontSize) {
    const parts = [];
    let tokens = [];
    let width = 0;

    const letters = [];
    for (const token of word.tokens) {
        if (token.type === 'text') {
            for (const char of getGraphemes(token.value)) letters.push({ type: 'text', value: char });
        } else {
            letters.push(token);
        }
    }

    for (const token of letters) {
        const tokenW = measureToken(ctx, token, fontSize);
        if (tokens.length > 0 && width + tokenW > maxW) {
            parts.push({ tokens, width });
            tokens = [];
            width = 0;
        }
        tokens.push(token);
        width += tokenW;
    }

    if (tokens.length > 0) parts.push({ tokens, width });
    return parts;
}

function wrapLines(ctx, words, maxW, fontSize) {
    const lines = [];
    let current = [];
    let currentW = 0;
    ctx.font = `${fontSize}px ${FONT_STACK}`;
    const spaceW = ctx.measureText(' ').width * SQUEEZE;

    for (const word of words) {
        const width = measureWord(ctx, word, fontSize);

        if (width > maxW && Number.isFinite(maxW)) {
            if (current.length > 0) {
                lines.push(current);
                current = [];
                currentW = 0;
            }
            for (const part of splitWord(ctx, word, maxW, fontSize)) {
                lines.push([{ ...part, width: part.width }]);
            }
            continue;
        }

        if (current.length === 0) {
            current = [{ ...word, width }];
            currentW = width;
        } else if (currentW + spaceW + width > maxW) {
            lines.push(current);
            current = [{ ...word, width }];
            currentW = width;
        } else {
            current.push({ ...word, width });
            currentW += spaceW + width;
        }
    }

    if (current.length > 0) lines.push(current);
    return lines;
}

function layout(ctx, words, fontSize, maxW, maxH) {
    const lines = wrapLines(ctx, words, maxW, fontSize);
    const spaceW = (() => {
        ctx.font = `${fontSize}px ${FONT_STACK}`;
        return ctx.measureText(' ').width * SQUEEZE;
    })();

    let fits = true;
    for (const line of lines) {
        const lineW = line.reduce((acc, w) => acc + w.width, 0) + (line.length - 1) * spaceW;
        if (lineW > maxW) { fits = false; break; }
    }

    if (lines.length * fontSize * LINE_H > maxH) fits = false;

    return { lines, spaceW, fits };
}

function fitSingleLine(ctx, words, maxW, maxH) {
    ctx.font = `1000px ${FONT_STACK}`;
    const spaceW = ctx.measureText(' ').width * SQUEEZE;
    const naturalW = words.reduce((acc, word, i) => acc + measureWord(ctx, word, 1000) + (i > 0 ? spaceW : 0), 0);

    if (naturalW <= 0) return 0;

    return Math.min(MAX_FONT, Math.floor((maxW / naturalW) * 1000));
}

function fitFontSize(ctx, words, maxW, maxH) {
    let low = MIN_FONT;
    let high = MAX_FONT;
    let best = MIN_FONT;

    while (low <= high) {
        const mid = (low + high) >> 1;
        if (layout(ctx, words, mid, maxW, maxH).fits) {
            best = mid;
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }

    return best;
}

function prepare(text) {
    const content = text.trim().toLowerCase();
    const words = content.split(/\s+/).map(word => ({ tokens: tokenizeWord(word) }));

    const measureCanvas = createCanvas(SIZE, SIZE);
    const mctx = measureCanvas.getContext('2d');

    const maxW = SIZE - PADDING * 2;
    const maxH = SIZE - PADDING * 2;

    const singleLineFont = fitSingleLine(mctx, words, maxW, maxH);
    const singleLine = singleLineFont >= maxH * 0.18;
    let fontSize = singleLine ? singleLineFont : fitFontSize(mctx, words, maxW, maxH);

    if (!singleLine && fontSize < MAX_FONT * 0.12 && words.length <= 4) {
        let readable = Math.round(MAX_FONT * 0.12);
        while (readable > MIN_FONT && layout(mctx, words, readable, maxW, maxH).lines.length * readable * LINE_H > maxH) {
            readable -= 2;
        }
        fontSize = readable;
    }
    const { lines, spaceW } = layout(mctx, words, fontSize, singleLine ? Infinity : maxW, maxH);

    const startY = PADDING + fontSize;
    const placed = [];
    let wordCount = 0;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const y = startY + i * fontSize * LINE_H;
        const lineW = line.reduce((acc, w) => acc + w.width, 0) + (line.length - 1) * spaceW;
        let x = (SIZE - lineW) / 2;

        for (let j = 0; j < line.length; j++) {
            placed.push({ tokens: line[j].tokens, x, y });
            x += line[j].width;
            if (j < line.length - 1) x += spaceW;
            wordCount++;
        }
    }

    return { fontSize, placed, wordCount };
}

async function drawLayer(prepared, reveal = Infinity, color = '#000000') {
    const layer = createCanvas(SIZE, SIZE);
    const ctx = layer.getContext('2d');
    ctx.fillStyle = color;

    let drawn = 0;
    for (const word of prepared.placed) {
        if (drawn >= reveal) break;
        let x = word.x;
        for (const token of word.tokens) {
            if (token.type === 'emoji') {
                const img = await getEmojiImage(token.value);
                if (img) ctx.drawImage(img, x, word.y - prepared.fontSize * 0.85, prepared.fontSize * 0.95, prepared.fontSize * 0.95);
                x += prepared.fontSize * 0.95;
            } else {
                const tokenW = measureToken(ctx, token, prepared.fontSize);
                ctx.save();
                ctx.translate(x, word.y);
                ctx.scale(SQUEEZE, 1);
                ctx.fillText(token.value, 0, 0);
                ctx.restore();
                x += tokenW;
            }
        }
        drawn++;
    }

    return layer;
}

function inkBounds(canvas) {
    const { width, height } = canvas;
    const data = canvas.getContext('2d').getImageData(0, 0, width, height).data;

    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (data[(y * width + x) * 4 + 3] > 12) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
    }

    return maxX < 0 ? null : { minX, minY, maxX, maxY };
}

const centerOffset = (bounds) => (bounds
    ? {
        dx: Math.round((SIZE - (bounds.maxX + bounds.minX + 1)) / 2),
        dy: Math.round((SIZE - (bounds.maxY + bounds.minY + 1)) / 2),
    }
    : { dx: 0, dy: 0 });

function compose(layer, config, dx, dy) {
    const canvas = createCanvas(SIZE, SIZE);
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = config.bg;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.filter = `blur(${BLUR}px)`;
    ctx.drawImage(layer, dx, dy);

    return canvas;
}

export async function generateBrat(text, theme = 'white') {
    ensureFont();

    const config = THEMES[theme] || THEMES.white;
    const prepared = prepare(text);

    const layer = await drawLayer(prepared, Infinity, config.text);
    const { dx, dy } = centerOffset(inkBounds(layer));

    return compose(layer, config, dx, dy).toBuffer('image/png');
}

export async function generateBratVideo(text, theme = 'white') {
    ensureFont();

    const config = THEMES[theme] || THEMES.white;
    const prepared = prepare(text);
    const { dx, dy } = centerOffset(inkBounds(await drawLayer(prepared, Infinity, config.text)));

    const steps = [];
    const chunk = Math.ceil(prepared.wordCount / VIDEO_MAX_STEPS);
    for (let count = chunk; count < prepared.wordCount; count += chunk) steps.push(count);
    steps.push(prepared.wordCount);

    const revealDelay = Math.min(900, Math.max(VIDEO_WORD_DELAY, Math.round(2400 / steps.length)));

    const gif = GIFEncoder();
    const out = createCanvas(VIDEO_SIZE, VIDEO_SIZE);
    const octx = out.getContext('2d');

    for (let i = 0; i < steps.length; i++) {
        const layer = await drawLayer(prepared, steps[i], config.text);
        const frame = compose(layer, config, dx, dy);

        octx.drawImage(frame, 0, 0, VIDEO_SIZE, VIDEO_SIZE);
        const { data } = octx.getImageData(0, 0, VIDEO_SIZE, VIDEO_SIZE);

        const palette = quantize(data, 256);
        const index = applyPalette(data, palette);
        const delay = i === steps.length - 1 ? VIDEO_HOLD_DELAY : revealDelay;

        gif.writeFrame(index, VIDEO_SIZE, VIDEO_SIZE, { palette, delay });
    }

    gif.finish();
    return Buffer.from(gif.bytesView());
}
