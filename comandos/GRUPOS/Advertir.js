import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { ZenConfig } from '../../zen.config.js';

const chatKey = (jid) => (jid || '').replace(/\./g, '_').replace(/@/g, '_at_');

export default new ZenCommand('warn')
  .addAlias('unwarn', 'delwarn', 'setwarnlimit', 'warns')
  .setCooldown(2)
  .setCategory('group')
  .requireGroup()
  .setUsage('@usuario <razón>')
  .onExecute(async (ctx) => {
    const command = ctx.commandName.toLowerCase();
    const group = await ctx.getGroup();

    if (command === 'setwarnlimit') {
      const isAdmin = await ctx.isSenderAdmin();
      if (!isAdmin) {
        await ctx.react('⚠️');
        return ctx.reply(
          `『 ⚠️ 』 *ACCESO DENEGADO*\n\n` +
          `> 🚧 esta llave solo la tienen los admins\n> si creés que te corresponde, hablá con uno`
        );
      }

      const num = parseInt(ctx.args[0], 10);
      if (isNaN(num) || num < 1 || num > 10) {
        await ctx.react('⚠️');
        return ctx.reply(
          `『 ⚠️ 』 *LÍMITE INVÁLIDO*\n\n` +
          `> 🤔 ese número no me sirve...\n> tirame uno entre 1 y 10`
        );
      }

      group.warnLimit = num;
      await group.save();
      await ctx.react('⚙️');
      return ctx.reply(
        `『 ⚙️ 』 *LÍMITE ACTUALIZADO*\n\n` +
        `> ✅ anotado en mi libreta\n> nuevo límite de advertencias: *${num}*`
      );
    }

    const targetJid = await ctx.resolveMentionTarget();

    if (command === 'warns') {
      const who = targetJid || ctx.sender;
      const targetUser = await ctx.getUserById(who);
      const key = chatKey(ctx.chat);
      const currentWarns = targetUser.warns?.[key] || 0;
      const limit = group.warnLimit || 3;

      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *ADVERTENCIAS*\n\n` +
        `> @${who.split('@')[0]} tiene *${currentWarns} / ${limit}* advertencias`,
        { mentions: [who] }
      );
    }

    const isAdmin = await ctx.isSenderAdmin();
    if (!isAdmin) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *ACCESO DENEGADO*\n\n` +
        `> 🚧 esta llave solo la tienen los admins\n> si creés que te corresponde, hablá con uno`
      );
    }

    if (!targetJid) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *USUARIO REQUERIDO*\n\n` +
        `> Mencioná al usuario o responde a su mensaje 🤨`
      );
    }

    if (targetJid === ctx.sock.user.id.split('@')[0].split(':')[0] + '@s.whatsapp.net') {
      await ctx.react('🤖');
      return ctx.reply(`『 ⚠️ 』 *AUTO-ADVERTENCIA*\n\n> 🤖 ¿autoadvertirme? ¿y quién me cuida a mí entonces?`);
    }

    let meta;
    try { meta = await ctx.sock.groupMetadata(ctx.chat); } catch { return ctx.reply(`『 ⚠️ 』 *ERROR DE RED*\n\n> 📡 se me cortó la señal con WhatsApp...\n> probá de nuevo en un momento`); }
    const participants = meta.participants || [];
    const pTarget = participants.find(p => p.id === targetJid);

    if (pTarget?.admin) {
      await ctx.react('🛡️');
      return ctx.reply(
        `『 ⚠️ 』 *ADMINISTRADOR PROTEGIDO*\n\n` +
        `> 🛡️ los admins están bajo mi protección, no se tocan`
      );
    }

    const targetUser = await ctx.getUserById(targetJid);
    const key = chatKey(ctx.chat);
    const limit = group.warnLimit || 3;

    if (!targetUser.warns) targetUser.warns = {};
    let currentWarns = targetUser.warns[key] || 0;

    if (['unwarn', 'delwarn'].includes(command)) {
      if (currentWarns <= 0) {
        await ctx.react('⚠️');
        return ctx.reply(
          `『 ⚠️ 』 *SIN ADVERTENCIAS*\n\n` +
          `> 🫤 ese usuario está impecable, no tiene advertencias`
        );
      }

      targetUser.warns[key] = currentWarns - 1;
      if (typeof targetUser.markModified === 'function') targetUser.markModified('warns');
      await targetUser.save();

      await ctx.react('♻️');
      return ctx.reply(
        `『 ♻️ 』 *ADVERTENCIA REMOVIDA*\n\n` +
        `> ✨ perdón aplicado: @${targetJid.split('@')[0]} queda con *${currentWarns - 1} / ${limit}*`,
        { mentions: [targetJid] }
      );
    }

    if (command === 'warn') {
      const isBotAdmin = await ctx.isBotAdmin();
      if (!isBotAdmin) {
        await ctx.react('⚠️');
        return ctx.reply(
          V.perm.botAdmin('expulsar')
        );
      }

      currentWarns += 1;

      if (currentWarns >= limit) {
        delete targetUser.warns[key];
        if (typeof targetUser.markModified === 'function') targetUser.markModified('warns');
        await targetUser.save();

        try { await ctx.sock.groups.kick(ctx.chat, [targetJid]); } catch {}
        await ctx.react('🚫');
        return ctx.reply(
          `『 🚫 』 *USUARIO EXPULSADO*\n\n` +
          `> @${targetJid.split('@')[0]} quedó afuera al llegar a *${limit} advertencias*\n> 🚫 que le sirva de lección al resto`,
          { mentions: [targetJid] }
        );
      } else {
        targetUser.warns[key] = currentWarns;
        if (typeof targetUser.markModified === 'function') targetUser.markModified('warns');
        await targetUser.save();

        const reason = ctx.args.join(' ').replace(/@\d+/g, '').trim() || 'No especificado';
        await ctx.react('⚠️');
        return ctx.reply(
          `『 ⚠️ 』 *ADVERTENCIA APLICADA*\n\n` +
          `> @${targetJid.split('@')[0]}, te dejé una advertencia\n` +
          `> *Motivo:* ${reason}\n` +
          `> *Estado:* ${currentWarns} / ${limit}\n` +
        `> ⚠️ si llegás a *${limit}*, quedás afuera`,
          { mentions: [targetJid] }
        );
      }
    }
  });