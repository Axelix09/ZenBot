import fs from 'node:fs';
import path from 'node:path';
import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { ZenConfig } from '../../zen.config.js';
import {
  deleteSubBot, isRunning, requesterNumber, isMainOwner,
  canManageSubBot, digits
} from '../../lib/services/subbots.js';
import { isUnownedSubBot } from '../../lib/services/subbot-claim.js';

const sessionExists = (numero) => fs.existsSync(path.resolve('ZenSessions', 'subbots', numero));

export default new ZenCommand('delbot')
  .addAlias('borrarbot')
  .setCooldown(3)
  .setCategory('jadibot')
  .onExecute(async (ctx) => {
    const sender = requesterNumber(ctx);
    const owner = isMainOwner(sender);
    const requested = digits(ctx.args[0]);

    if (ctx.sock.isSubBot) {
      const self = digits(ctx.sock.subbotNumber);

      if (requested && requested !== self) {
        if (!canManageSubBot(ctx, requested)) {
          return ctx.reply(isUnownedSubBot(requested)
            ? `『 ⚠️ 』 *SIN DUEÑO*\n\n> La instancia (+${requested}) no tiene dueño registrado\n> Reclamala con *${ZenConfig.prefix}reclamarbot ${requested}*`
            : V.perm.owner(self, 'eliminar ese sub-bot'));
        }
        if (!isRunning(requested) && !sessionExists(requested)) {
          return ctx.reply(`『 ❌ 』 *ERROR*\n\n> No existe ninguna sesión guardada para +${requested}`);
        }
        const wasRunning = isRunning(requested);
        await deleteSubBot(requested);
        return ctx.reply(
          `『 🗑️ 』 *ELIMINADO*\n\n> La sesión de (+${requested}) fue borrada permanentemente del servidor.` +
          (wasRunning ? '' : `\n> _Como estaba pausada, quitá el dispositivo desde WhatsApp > Dispositivos vinculados 😉_`)
        );
      }

      if (sender !== self && !owner) {
        return ctx.reply(V.perm.owner(self, 'eliminar este sub-bot'));
      }
      await ctx.reply(`『 🗑️ 』 *ELIMINADO*\n\n> La sesión fue borrada permanentemente del servidor`);
      return deleteSubBot(self);
    }

    const numero = owner && requested ? requested : sender;

    if (!isRunning(numero) && !sessionExists(numero)) {
      return ctx.reply(`『 ❌ 』 *ERROR*\n\n> No tenés ninguna sesión guardada`);
    }

    const wasRunning = isRunning(numero);
    await deleteSubBot(numero);
    return ctx.reply(
      `『 🗑️ 』 *ELIMINADO*\n\n> Los datos de la sesión (+${numero}) fueron borrados.` +
      (wasRunning ? '' : `\n> _Como estaba pausada, quitá el dispositivo desde WhatsApp > Dispositivos vinculados 😉_`)
    );
  });
