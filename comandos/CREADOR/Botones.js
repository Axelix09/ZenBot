import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { getSettings, updateSettings } from '../../lib/services/admin-store.js';

export default new ZenCommand('botones')
  .addAlias('buttons', 'botonesglobal', 'togglebuttons')
  .setCooldown(2)
  .setCategory('Owner')
  .requireOwner()
  .setUsage('[on|off]')
  .onExecute(async (ctx) => {
    const arg = String(ctx.args?.[0] || '').trim().toLowerCase();
    const current = getSettings().buttons === 'off' ? 'off' : 'on';

    let next = arg;
    if (!next) next = current === 'on' ? 'off' : 'on';
    if (!['on', 'off'].includes(next)) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *USO CORRECTO*\n\n` +
        `> ${ZenConfig.prefix}botones [on|off]\n` +
        `> _Ejemplo: ${ZenConfig.prefix}botones off_\n\n` +
        `> *Estado actual:* ${current.toUpperCase()}`
      );
    }

    if (next === current) {
      await ctx.react('ℹ️');
      return ctx.reply(
        `『 ℹ️ 』 *SIN CAMBIOS*\n\n` +
        `> Los botones ya están en *${current.toUpperCase()}*`
      );
    }

    await ctx.react('⏳');
    try {
      updateSettings({ buttons: next }, ctx.sender || 'owner');
    } catch (error) {
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR*\n\n> ${error?.message || 'No se pudo guardar.'}`);
    }

    await ctx.react(next === 'on' ? '✅' : '🚫');
    return ctx.reply(
      `『 ${next === 'on' ? '✅' : '🚫'} 』 *BOTONES ${next.toUpperCase()}*\n\n` +
      `✦ *Estado global:* ${next.toUpperCase()}\n` +
      `> _Afecta a todos los bots (principal y sub-bots)._`
    );
  });
