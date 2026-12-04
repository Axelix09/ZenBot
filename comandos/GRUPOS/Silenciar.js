import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';

const warnedMutedUsers = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [key, timestamp] of warnedMutedUsers.entries()) {
    if (now - timestamp > 3600000) {
      warnedMutedUsers.delete(key);
    }
  }
}, 300000).unref?.();

export default new ZenCommand('silenciar')
  .addAlias('desilenciar', 'dessilenciar', 'mute', 'unmute')
  .setCooldown(2)
  .setCategory('group')
  .requireGroup()
  .requireAdmin()
  .requireBotAdmin()
  .setUsage('@usuario')
  .onExecute(async (ctx) => {
    const command = ctx.commandName.toLowerCase();
    const isUnmute = ['desilenciar', 'dessilenciar', 'unmute'].includes(command);

    const targetJid = await ctx.resolveMentionTarget();

    if (!targetJid) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 ⚠️ 』 *USUARIO REQUERIDO*\n\n` +
        `> Mencioná al usuario o responde a su mensaje`
      );
    }

    const ownerJids = ZenConfig.ownerNumbers.map(n => n.replace(/[^0-9]/g, '') + '@s.whatsapp.net');
    if (ownerJids.includes(targetJid)) {
      await ctx.react('👑');
      return ctx.reply(`『 ⚠️ 』 *PROPIETARIO PROTEGIDO*\n\n> 👑 el propietario está por encima de mis reglas`);
    }

    let meta;
    try { meta = await ctx.sock.groupMetadata(ctx.chat); } catch { return ctx.reply(`『 ⚠️ 』 *ERROR DE RED*\n\n> 📡 se me cortó la señal con WhatsApp...\n> probá de nuevo en un momento`); }
    const participants = meta.participants || [];
    const pTarget = participants.find(p => p.id === targetJid);

    if (pTarget?.admin) {
      await ctx.react('🛡️');
      return ctx.reply(`『 ⚠️ 』 *ADMINISTRADOR PROTEGIDO*\n\n> 🛡️ a los admins no los toco, son intocables`);
    }

    const group = await ctx.getGroup();
    if (!group.silencedUsers) group.silencedUsers = [];

    const index = group.silencedUsers.indexOf(targetJid);
    const warnKey = `${ctx.chat}-${targetJid}`;

    if (isUnmute) {
      if (index === -1) {
        await ctx.react('⚠️');
        return ctx.reply(
          `『 ⚠️ 』 *NO ESTÁ SILENCIADO*\n\n` +
          `> @${targetJid.split('@')[0]} está hablando libre, nunca lo silencié`,
          { mentions: [targetJid] }
        );
      }

      group.silencedUsers.splice(index, 1);
      if (typeof group.markModified === 'function') group.markModified('silencedUsers');
      await group.save();

      warnedMutedUsers.delete(warnKey);

      await ctx.react('🔊');
      return ctx.reply(
        `『 🔊 』 *USUARIO DES-SILENCIADO*\n\n` +
        `> 🔊 le devolví la voz a @${targetJid.split('@')[0]}, bienvenido de vuelta`,
        { mentions: [targetJid] }
      );
    } else {
      if (index !== -1) {
        await ctx.react('⚠️');
        return ctx.reply(
          `『 ⚠️ 』 *YA ESTÁ SILENCIADO*\n\n` +
          `> 🔇 @${targetJid.split('@')[0]} ya estaba en modo silencio`,
          { mentions: [targetJid] }
        );
      }

      group.silencedUsers.push(targetJid);
      if (typeof group.markModified === 'function') group.markModified('silencedUsers');
      await group.save();

      warnedMutedUsers.delete(warnKey);

      await ctx.react('🤐');
      return ctx.reply(
        `『 🤐 』 *USUARIO SILENCIADO*\n\n` +
        `> 🔇 modo silencio activado para @${targetJid.split('@')[0]}\n> todo lo que mande va derecho a la basura`,
        { mentions: [targetJid] }
      );
    }
  });

export const silenceListener = {
  async before(msg, sock, ctx) {
    if (!ctx.isGroup || ctx.rawMsg.key.fromMe) return;

    const groupDb = await ctx.getGroup();
    if (!groupDb || !groupDb.silencedUsers?.length) return;

    if (groupDb.silencedUsers.includes(ctx.sender)) {
      const isBotAdmin = await ctx.isBotAdmin();
      if (!isBotAdmin) return;

      try {
        await sock.sendMessage(ctx.chat, { delete: ctx.rawMsg.key });
      } catch {}

      const warnKey = `${ctx.chat}-${ctx.sender}`;
      if (!warnedMutedUsers.has(warnKey)) {
        warnedMutedUsers.set(warnKey, Date.now());
        try {
          await sock.sendMessage(ctx.chat, {
            text: `『 🤐 』 *SISTEMA DE CONTROL*\n\n> @${ctx.sender.split('@')[0]}, estás silenciado. Todo lo que envíes será eliminado`,
            mentions: [ctx.sender]
          });
        } catch {}
      }
    }
  }
};