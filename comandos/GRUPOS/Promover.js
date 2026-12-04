import { ZenCommand } from '../../lib/core/factory.js';

export default new ZenCommand('promover')
  .addAlias('promote', 'admin')
  .setCooldown(2)
  .setCategory('group')
  .requireGroup()
  .requireAdmin()
  .requireBotAdmin()
  .setUsage('@usuario')
  .onExecute(async (ctx) => {
    const targetJid = await ctx.resolveMentionTarget();
    if (!targetJid) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *USUARIO REQUERIDO*\n\n> 🤨 mándame un objetivo:\n` +
        `> mencioná al usuario que querés ascender`
      );
    }

    await ctx.sock.groups.promote(ctx.chat, [targetJid]);
    await ctx.react('⬆️');
    return ctx.reply(
      `『 ⬆️ 』 *ADMINISTRADOR PROMOVIDO*\n\n` +
      `> 👑 @${targetJid.split('@')[0]} ahora tiene poder de admin\n> que lo use con sabiduría`,
      { mentions: [targetJid] }
    );
  });