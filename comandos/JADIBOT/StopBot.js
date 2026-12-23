import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { ZenConfig } from '../../zen.config.js';
import {
  pauseSubBot, isRunning, requesterNumber, isMainOwner,
  canManageSubBot, digits
} from '../../lib/services/subbots.js';
import { isUnownedSubBot } from '../../lib/services/subbot-claim.js';

export default new ZenCommand('stopbot')
  .addAlias('pausarbot')
  .setCooldown(3)
  .setCategory('jadibot')
  .onExecute(async (ctx) => {
    const prefix = ZenConfig.prefix;
    const sender = requesterNumber(ctx);
    const owner = isMainOwner(sender);
    const requested = digits(ctx.args[0]);

    if (ctx.sock.isSubBot) {
      const self = digits(ctx.sock.subbotNumber);

      if (requested && requested !== self) {
        if (!canManageSubBot(ctx, requested)) {
          return ctx.reply(isUnownedSubBot(requested)
            ? `『 ⚠️ 』 *SIN DUEÑO*\n\n> La instancia (+${requested}) no tiene dueño registrado\n> Reclamala con *${prefix}reclamarbot ${requested}*`
            : V.perm.owner(self, 'pausar ese sub-bot'));
        }
        if (!isRunning(requested)) {
          return ctx.reply(`『 ℹ️ 』 *BOT OFF*\n\n> El sub-bot (+${requested}) ya estaba apagado`);
        }
        await pauseSubBot(requested);
        return ctx.reply(
          `『 ⏸️ 』 *PAUSADO*\n\n> Se pausó únicamente el sub-bot (+${requested})\n` +
          `> _Tus datos siguen guardados. Usá ${prefix}bot on ${requested} para reactivarlo._`
        );
      }

      if (sender !== self && !owner) {
        return ctx.reply(V.perm.owner(self, 'pausar este sub-bot'));
      }
      await ctx.reply(`『 ⏸️ 』 *PAUSADO*\n\n> Sesión desconectada temporalmente\n> Para reactivarla, usá *${prefix}serbot* en el bot principal.`);
      return pauseSubBot(self);
    }

    const numero = owner && requested ? requested : sender;

    if (!isRunning(numero)) {
      return ctx.reply(`『 ❌ 』 *ERROR*\n\n> No tenés ninguna sesión activa en este momento`);
    }

    await pauseSubBot(numero);
    return ctx.reply(`『 ⏸️ 』 *PAUSADO*\n\n> El sub-bot (+${numero}) fue apagado\n> _Tus datos siguen guardados. Usá ${prefix}serbot para reactivarlo._`);
  });
