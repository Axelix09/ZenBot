import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';

const LUX = (process.env.LUX_API_URL || 'https://luxinfinity.vercel.app').replace(/\/$/, '');

export default new ZenCommand('bienvenida')
  .addAlias('welcome', 'bienvenido')
  .setCooldown(5)
  .setCategory('Grupos')
  .setUsage('')
  .onExecute(async (ctx) => {
    if (!ctx.isGroup) {
      await ctx.react('⚠️');
      return ctx.reply(`『 ⚠️ 』 *SOLO EN GRUPOS*\n\n> Este comando solo funciona en grupos.`);
    }

    const group = await ctx.getGroup();
    const groupName = (await ctx.sock.groupMetadata(ctx.chat).catch(() => null))?.subject || 'Grupo';
    const welcomeText = group?.welcome || 'Bienvenido/a {user} al grupo {group}!';

    let avatar = null;
    try { avatar = await ctx.sock.profile.pictureUrl(ctx.sender, 'image'); } catch {}

    await ctx.react('⏳');
    try {
      const params = new URLSearchParams({ username: ctx.sender.split('@')[0], group: groupName });
      if (avatar) params.set('avatar', avatar);
      const res = await fetch(`${LUX}/api/canvas/welcome?${params}`, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      await ctx.react('✅');
      await ctx.sock.sendMessage(ctx.chat, { image: await prepareOutboundMedia(buf), caption: welcomeText.replace('{user}', '@' + ctx.sender.split('@')[0]).replace('{group}', groupName) }, { quoted: ctx.rawMsg, mentions: [ctx.sender] });
    } catch (e) {
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR AL GENERAR*\n\n> No pude generar la tarjeta de bienvenida\n> ${String(e?.message || '').slice(0, 120)}`);
    }
  });
