import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { ZenConfig } from '../../zen.config.js';
import {
  listRunning, countRunning, getLimit, listOwnedSubBots,
  requesterNumber, isMainOwner, digits
} from '../../lib/services/subbots.js';
import { listUnownedSubBots } from '../../lib/services/subbot-claim.js';

export default new ZenCommand('bots')
  .addAlias('listabots', 'subbots')
  .setCooldown(3)
  .setCategory('jadibot')
  .onExecute(async (ctx) => {
    const prefix = ZenConfig.prefix;

    if (ctx.sock.isSubBot) {
      const self = digits(ctx.sock.subbotNumber);
      const sender = requesterNumber(ctx);
      if (sender !== self && !isMainOwner(sender)) {
        return ctx.reply(V.perm.owner(self, 'ver los sub-bots de esta sesión'));
      }

      const owned = listOwnedSubBots(self);
      const unowned = listUnownedSubBots(self);
      if (!owned.length && !unowned.length) {
        return ctx.reply(
          `『 ℹ️ 』 *SIN SUB-BOTS*\n\n` +
          `> Nadie creó un sub-bot desde este número todavía\n` +
          `> _Usá ${prefix}serbot para alojar uno._`
        );
      }

      const lines = owned
        .map((bot, index) => `> *${index + 1}.* wa.me/${bot.numero} — ${bot.running ? '🟢 activo' : '⏸️ pausado'}`)
        .join('\n');
      const orphanLines = unowned
        .map((bot, index) => `> *${index + 1}.* wa.me/${bot.numero} — ${bot.running ? '🟢 activo' : '⏸️ pausado'} *(sin dueño)*`)
        .join('\n');

      return ctx.reply(
        `『 🤖 』 *MIS SUB-BOTS*\n\n` +
        `> 📊 *Creados desde este número:* ${owned.length}\n\n` +
        (owned.length ? `${lines}\n\n` : '') +
        (unowned.length
          ? `『 📭 』 *SIN DUEÑO:* ${unowned.length}\n` +
            `> _Instancias de antes de esta versión._\n` +
            `${orphanLines}\n` +
            `> _Reclamalas con ${prefix}reclamarbot <número>._\n\n`
          : '') +
        `> ${prefix}bot off <número> — pausar\n` +
        `> ${prefix}delbot <número> — borrar`,
        { mentions: [] }
      );
    }

    const running = listRunning();

    if (!running.length) {
      return ctx.reply(`『 ℹ️ 』 *VACÍO*\n\n> No hay ningún sub-bot activo en este momento\n> _Usá ${prefix}serbot para alojar el tuyo._`);
    }

    const lines = running.map((numero, index) => `> *${index + 1}.* wa.me/${numero}`).join('\n');
    return ctx.reply(
      `『 🤖 』 *SUB-BOTS*\n\n` +
      `> 📊 *Conectados:* ${countRunning()} de ${getLimit()}\n\n` +
      `${lines}\n\n` +
      `> _Usá ${prefix}serbot para alojar el tuyo._`,
      { mentions: [] }
    );
  });
