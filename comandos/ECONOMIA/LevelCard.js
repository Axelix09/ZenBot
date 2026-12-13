import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';

const LUX = (process.env.LUX_API_URL || 'https://luxinfinity.vercel.app').replace(/\/$/, '');

export default new ZenCommand('levelcard')
  .addAlias('rankcard', 'tarjetanivel', 'niveltarjeta')
  .setCooldown(5)
  .setCategory('economia')
  .requireRegistration()
  .setUsage('')
  .onExecute(async (ctx) => {
    const user = await ctx.getUser();
    const userName = user.name || user.nickname || 'Usuario';
    const group = ctx.isGroup ? (await ctx.getGroup()) : null;
    const groupName = ctx.isGroup ? (ctx.sock?.groupMetadata ? (await ctx.sock.groupMetadata(ctx.chat).catch(() => null))?.subject : 'Grupo') : 'ZenBot';

    await ctx.react('⏳');

    try {
      const avatar = await (async () => {
        try {
          return await ctx.sock.profile.pictureUrl(ctx.sender, 'image');
        } catch {
          return null;
        }
      })();

      const level = Number(user.level) || 1;
      const xp = Number(user.xp) || 0;
      const maxXp = level * 150;

      const params = new URLSearchParams({
        username: userName,
        group: String(groupName || 'ZenBot'),
        level: String(level),
        xp: String(xp),
        maxXp: String(maxXp)
      });
      if (avatar) params.set('avatar', avatar);

      const res = await fetch(`${LUX}/api/canvas/rank?${params}`, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());

      await ctx.react('✅');
      await ctx.sock.sendMessage(ctx.chat, {
        image: buf,
        caption: `『 🏆 』 *LEVEL CARD*\n\n✦ *Usuario:* ${userName}\n✦ *Nivel:* ${level}\n✦ *XP:* ${xp}/${maxXp}\n✦ *Rol:* ${user.role || '-'}`
      }, { quoted: ctx.rawMsg });
    } catch (e) {
      await ctx.react('❌');
      return ctx.reply(
        `『 ❌ 』 *ERROR AL GENERAR*\n\n> No pude generar tu tarjeta de nivel\n> ${String(e?.message || '').slice(0, 120)}`
      );
    }
  });
