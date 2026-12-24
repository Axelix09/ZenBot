import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';

const PLATAFORMAS = 'YouTube, Facebook, TikTok, Instagram, X, Threads, SoundCloud, Spotify, MediaFire, Drive, Mega, AN1 y Lectulandia';

export default new ZenCommand('autodescargas')
  .addAlias('autodl', 'autodescarga')
  .setCooldown(2)
  .setCategory('group')
  .requireGroup()
  .requireAdmin()
  .setUsage('[on|off]')
  .onExecute(async (ctx) => {
    const [modo] = ctx.args;
    const group = await ctx.getGroup();

    if (!modo) {
      await ctx.react('📥');
      return ctx.reply(
        `『 📥 』 *AUTODESCARGAS*\n\n` +
        `> Estado: *${group.autodescargas ? 'ACTIVADO ✅' : 'DESACTIVADO ⬜'}*\n\n` +
        `✦ *Uso:*\n` +
        `  • ${ZenConfig.prefix}${ctx.commandName} on ➜ Activar\n` +
        `  • ${ZenConfig.prefix}${ctx.commandName} off ➜ Desactivar\n\n` +
        `> _Cuando está activo, el bot descarga solo los links de ${PLATAFORMAS}._`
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

    group.autodescargas = ['on', 'activar'].includes(sub);
    if (typeof group.markModified === 'function') group.markModified('autodescargas');
    await group.save();

    await ctx.react('✅');
    return ctx.reply(
      `『 ✅ 』 *AUTODESCARGAS ${group.autodescargas ? 'ACTIVADO' : 'DESACTIVADO'}*\n\n` +
      `> ${group.autodescargas
        ? `El bot descargará solo los links de ${PLATAFORMAS}.`
        : 'El bot ya no descargará links por su cuenta.'}`
    );
  });
