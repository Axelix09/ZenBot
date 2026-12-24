import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';

export default new ZenCommand('sinprefijo')
  .addAlias('noprefix', 'sinprefix')
  .setCooldown(2)
  .setCategory('group')
  .requireGroup()
  .requireAdmin()
  .setUsage('[on|off]')
  .onExecute(async (ctx) => {
    const [modo] = ctx.args;
    const group = await ctx.getGroup();

    if (!modo) {
      await ctx.react('⚙️');
      return ctx.reply(
        `『 ⚙️ 』 *MODO SIN PREFIJO*\n\n` +
        `> Estado: *${group.sinPrefijo ? 'ACTIVADO ✅' : 'DESACTIVADO ⬜'}*\n\n` +
        `✦ *Uso:*\n` +
        `  • ${ZenConfig.prefix}${ctx.commandName} on ➜ Activar\n` +
        `  • ${ZenConfig.prefix}${ctx.commandName} off ➜ Desactivar\n\n` +
        `> _Cuando está activo, podés escribir el comando sin prefijo._\n` +
        `> _Ejemplo: menu en vez de ${ZenConfig.prefix}menu_`
      );
    }

    const sub = modo.toLowerCase();

    if (!['on', 'off', 'activar', 'desactivar'].includes(sub)) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *OPCIÓN INVÁLIDA*\n\n` +
        `> Usá: *${ZenConfig.prefix}${ctx.commandName} on* o *${ZenConfig.prefix}${ctx.commandName} off*`
      );
    }

    group.sinPrefijo = ['on', 'activar'].includes(sub);
    if (typeof group.markModified === 'function') group.markModified('sinPrefijo');
    await group.save();

    await ctx.react('✅');
    return ctx.reply(
      `『 ✅ 』 *MODO SIN PREFIJO ${group.sinPrefijo ? 'ACTIVADO' : 'DESACTIVADO'}*\n\n` +
      `> ${group.sinPrefijo
        ? `Ya podés escribir comandos sin prefijo. Ejemplo: *menu*`
        : `Volvé a usar el prefijo *${ZenConfig.prefix}*.`}`
    );
  });
