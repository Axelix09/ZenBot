import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { ZenConfig } from '../../zen.config.js';
import { claimSubBot } from '../../lib/services/subbot-claim.js';
import { requesterNumber, isMainOwner, digits } from '../../lib/services/subbots.js';

const usage = (prefix) =>
  `『 ⚙️ 』 *USO*\n\n> ${prefix}reclamarbot <número>\n> _Solo desde un sub-bot y solo para instancias sin dueño._`;

export default new ZenCommand('reclamarbot')
  .addAlias('adoptarbot', 'claimbot')
  .setCooldown(3)
  .setCategory('jadibot')
  .setUsage('<número>')
  .onExecute(async (ctx) => {
    const prefix = ZenConfig.prefix;
    const sender = requesterNumber(ctx);
    const target = digits(ctx.args[0]);

    if (!ctx.sock.isSubBot) {
      return ctx.reply(`『 ℹ️ 』 *SOLO SUB-BOTS*\n\n> El bot principal ya controla todas las instancias\n> _Este comando es para el dueño de un sub-bot._`);
    }

    const self = digits(ctx.sock.subbotNumber);
    if (sender !== self && !isMainOwner(sender)) {
      return ctx.reply(V.perm.owner(self, 'reclamar instancias de este número'));
    }

    if (!/^\d{8,15}$/.test(target) || target === self) return ctx.reply(usage(prefix));

    const result = claimSubBot(self, target);

    if (result === 'taken') {
      return ctx.reply(
        `『 ⚠️ 』 *YA TIENE DUEÑO*\n\n> La instancia (+${target}) ya pertenece a otro número\n> _Nadie puede cambiar ese dueño desde acá._`
      );
    }
    if (result === 'missing') {
      return ctx.reply(
        `『 ⚠️ 』 *SIN INSTANCIA*\n\n> No hay una sesión guardada de +${target}\n> _Usá ${prefix}serbot para vincularlo._`
      );
    }
    if (result !== 'ok') return ctx.reply(usage(prefix));

    return ctx.reply(
      `『 ✅ 』 *INSTANCIA RECLAMADA*\n\n` +
      `> El sub-bot (+${target}) ahora pertenece a este número\n` +
      `> ${prefix}bot off ${target} — pausar\n` +
      `> ${prefix}bot on ${target} — encender\n` +
      `> ${prefix}delbot ${target} — borrar\n` +
      `> _El bot principal mantiene el control total._`
    );
  });
