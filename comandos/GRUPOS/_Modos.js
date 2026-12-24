import { Soul } from '../../soul.js';
import { ZenConfig } from '../../zen.config.js';
import { getMessageBody } from '../../lib/messaging/command-input.js';
import { PermissionLevel } from '../../lib/core/permissions.js';

const AUTO_DOWNLOAD_RULES = [
  [/(?:youtube\.com|youtu\.be)\//i, 'ytmp4'],
  [/(?:facebook\.com|fb\.watch|fb\.com)\//i, 'fbdl'],
  [/(?:tiktok\.com|vt\.tiktok\.com)\//i, 'ttkdl'],
  [/(?:instagram\.com|instagr\.am)\//i, 'igdl'],
  [/(?:twitter\.com|x\.com)\/[^/]+\/status\//i, 'twitter'],
  [/(?:threads\.net|threads\.com)\//i, 'threads'],
  [/(?:soundcloud\.com)\//i, 'soundcloud'],
  [/(?:open\.spotify\.com)\//i, 'spotify'],
  [/(?:mediafire\.com)\//i, 'mediafire'],
  [/(?:drive\.google\.com)\//i, 'gdrive'],
  [/(?:mega\.nz)\//i, 'mega'],
  [/(?:an1\.com)\//i, 'an1'],
  [/(?:lectulandia\.co)\//i, 'libro']
];

const normalize = (texto) => (texto || '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim();

const autoDownloadCommand = (texto) => {
  const url = String(texto || '').match(/https?:\/\/[^\s]+/i)?.[0] || '';
  if (!url) return null;
  const rule = AUTO_DOWNLOAD_RULES.find(([regex]) => regex.test(url));
  return rule ? [rule[1], url] : null;
};

const prefixesOf = () => (Array.isArray(ZenConfig.prefixes) && ZenConfig.prefixes.length
  ? ZenConfig.prefixes.filter((p) => typeof p === 'string' && p)
  : [ZenConfig.prefix]);

const hasPrefix = (texto) => prefixesOf().some((p) => texto.startsWith(p));

export async function before(msg, sock, ctx) {
  if (!ctx.isGroup || ctx.rawMsg?.key?.fromMe) return;

  const group = await ctx.getGroup();
  if (!group) return;
  if (!group.autodescargas && !group.sinPrefijo) return;

  const text = getMessageBody(msg).trim();
  if (!text || hasPrefix(text)) return;

  let target = null;
  let args = [];

  if (group.autodescargas) {
    const found = autoDownloadCommand(text);
    if (found) {
      target = found[0];
      args = [found[1]];
    }
  }

  if (!target && group.sinPrefijo) {
    const [first, ...rest] = text.split(/\s+/);
    const name = normalize(first);
    const real = Soul.aliases.get(name) || name;
    if (Soul.commands.has(real)) {
      target = real;
      args = rest;
    }
  }

  if (!target) return;
  const command = Soul.commands.get(target);
  if (!command) return;

  const bypass = ['disable', 'enable', 'activar', 'desactivar', 'menu', 'help', 'comandos'];
  if (!bypass.includes(command.name)) {
    const cat = normalize(command.categoryName);
    if (group.disabledCmds?.includes(command.name) || group.disabledCategories?.includes(cat)) return;
  }

  const isOwner = ctx.fromMe || ZenConfig.ownerNumbers
    .map((num) => num.replace(/[^0-9]/g, '') + '@s.whatsapp.net')
    .includes(ctx.sender);

  if (group.onlyadmin && !isOwner) {
    const isAdmin = await ctx.isSenderAdmin();
    if (!isAdmin) return;
  }

  if (command.isNsfw && (!ZenConfig.nsfwEnabled || !group.nsfw)) return;

  if (command.permissionLevel === PermissionLevel.OWNER && !isOwner) return;

  if ((command.adminOnly || command.permissionLevel === PermissionLevel.ADMIN) && !isOwner) {
    const isAdmin = await ctx.isSenderAdmin();
    if (!isAdmin) return;
  }

  if (command.needsBotAdmin && !(await ctx.isBotAdmin())) return;

  ctx.args = args;
  ctx.commandName = target;
  ctx.sock.__zenbotCurrentCategory = command.categoryName;
  ctx.sock.__zenbotCurrentCommand = command.name;

  try {
    await command.handler(ctx);
  } finally {
    delete ctx.sock.__zenbotCurrentCategory;
    delete ctx.sock.__zenbotCurrentCommand;
  }
}
