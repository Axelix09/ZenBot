// ZenBot © Axelix09 — tarjetas de bienvenida, despedida y nivel.
// Cada tarjeta y cada temporada (normal, navidad, halloween) tiene su propio diseño.
import crypto from 'node:crypto';
import { createCanvas } from '@napi-rs/canvas';
import {
    WIDTH, HEIGHT, FONTS, SIZES, BOLD, LETTER_SPACING, ALIGN,
    ensureFont, fontString, drawTextBlock, softenUppercase, cleanText,
    roundRectPath, drawDescriptionPanel, drawInfoBar, drawBarContent,
    drawHeaderBranding, drawFooterBranding, drawSideAccent, drawWelcomeUnderline,
    drawBackground, loadBackground, loadAvatar, drawAvatar,
    getTemplate, getCardTexts, drawSeasonBackdrop,
} from './card-theme.js';
import { getSeason } from '../runtime/season.js';

// ---------- tarjeta de nivel ----------

function drawProgressPanel(ctx, box, palette, xp, maxXp) {
    drawDescriptionPanel(ctx, box, palette);

    const left = box.x + 40;
    const right = box.x + box.w - 40;

    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = fontString(FONTS.description, 24, false);
    ctx.fillStyle = palette.label;
    ctx.textAlign = 'left';
    ctx.fillText('Progreso', left, box.y + 26);
    ctx.textAlign = 'right';
    ctx.fillText(`${xp} / ${maxXp} XP`, right, box.y + 26);

    const bx = left;
    const by = box.y + 48;
    const bw = box.w - 80;
    const bh = 18;

    roundRectPath(ctx, bx, by, bw, bh, bh / 2);
    ctx.fillStyle = 'rgba(9, 42, 88, 0.55)';
    ctx.fill();

    const prog = maxXp > 0 ? Math.max(0, Math.min(1, xp / maxXp)) : 0;
    if (prog > 0) {
        roundRectPath(ctx, bx, by, Math.max(bh, bw * prog), bh, bh / 2);
        ctx.fillStyle = palette.accent;
        ctx.fill();
    }

    roundRectPath(ctx, bx, by, bw, bh, bh / 2);
    ctx.strokeStyle = palette.inner;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
}

export async function renderLevelCard({ username = '', group = '', avatar = null, level = 1, xp = 0, maxXp = 0 } = {}) {
    const season = getSeason();
    const template = getTemplate('level', season);
    const layout = template.layout;
    const palette = template.palette;
    const texts = getCardTexts('level', season);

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
    drawSeasonBackdrop(ctx, season, 'level');

    drawHeaderBranding(ctx, template, 'level');
    drawFooterBranding(ctx, template, 'level');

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
    drawTextBlock(ctx, softenUppercase(`¡Nivel ${level}!`, FONTS.welcome), {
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

    drawProgressPanel(ctx, layout.progress, palette, xp, maxXp);

    return canvas.toBuffer('image/png');
}

// ---------- render de bienvenida y despedida ----------

const CACHE_TTL_MS = 60_000;
const CACHE_MAX = 16;

const cache = new Map();
const inflight = new Map();

async function renderCard({ kind, username, group, avatar }) {
    const season = getSeason();
    const template = getTemplate(kind, season);
    const layout = template.layout;
    const palette = template.palette;
    const texts = getCardTexts(kind, season);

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
    drawSeasonBackdrop(ctx, season, template.id);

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

    if (layout.description && texts.description) {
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
    }

    return canvas.toBuffer('image/png');
}

export async function renderWelcomeCard({ kind = 'welcome', username = '', group = '', avatar = null } = {}) {
    const key = crypto.createHash('sha256')
        .update(JSON.stringify({ kind, username, group, season: getSeason(), avatar: typeof avatar === 'string' ? avatar : '' }))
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
