import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { ZenConfig } from '../../zen.config.js';
import {
  startSubBot,
  pauseSubBot,
  pauseAllSubBots,
  hasSession,
  isRunning,
  requesterNumber,
  isMainOwner,
  canManageSubBot,
  digits
} from '../../lib/services/subbots.js';

const usage = (prefix) =>
  `『 ⚙️ 』 *USO*\n\n> ${prefix}bot on — encender tu sub-bot\n> ${prefix}bot off — apagar tu sub-bot`;

export default new ZenCommand('bot')
  .addAlias('botonoff')
  .setCooldown(2)
  .setCategory('jadibot')
  .setUsage('on | off')
  .onExecute(async (ctx) => {
    const prefix = ZenConfig.prefix;
    const action = String(ctx.args[0] || '').toLowerCase();
    const sender = requesterNumber(ctx);
    const mainOwner = isMainOwner(sender);

    if (!['on', 'off'].includes(action)) return ctx.reply(usage(prefix));

    if (action === 'off' && String(ctx.args[1] || '').toLowerCase() === 'todos') {
      if (ctx.sock.isSubBot || !mainOwner) {
        return ctx.reply(V.perm.mainOwner('apagar todos los sub-bots'));
      }
      const total = await pauseAllSubBots();
      return ctx.reply(`『 ⏸️ 』 *SUB-BOTS APAGADOS*\n\n> Se pausaron *${total}* sub-bot(s)\n> El bot principal continúa activo.`);
    }

    const requested = digits(ctx.args[1]);

    if (ctx.sock.isSubBot) {
      const self = digits(ctx.sock.subbotNumber);

      if (requested && requested !== self) {
        if (!canManageSubBot(ctx, requested)) {
          return ctx.reply(V.perm.owner(self, 'controlar ese sub-bot'));
        }

        if (action === 'off') {
          if (!isRunning(requested)) {
            return ctx.reply(`『 ℹ️ 』 *BOT OFF*\n\n> El sub-bot (+${requested}) ya estaba apagado`);
          }
          await pauseSubBot(requested);
          return ctx.reply(`『 ⏸️ 』 *BOT OFF*\n\n> Se pausó únicamente el sub-bot (+${requested})`);
        }

        if (!hasSession(requested)) {
          return ctx.reply(`『 ⚠️ 』 *SIN SESIÓN*\n\n> No existe una sesión guardada para +${requested}. Usá *${prefix}serbot* para vincularlo`);
        }
        if (isRunning(requested)) {
          return ctx.reply(`『 ✅ 』 *BOT ON*\n\n> El sub-bot (+${requested}) ya está activo`);
        }
        if (!startSubBot(requested)) {
          return ctx.reply(`『 ⚠️ 』 *ERROR DE INICIO*\n\n> No se pudo iniciar el sub-bot (+${requested}) por límite de instancias o falta de memoria RAM en el servidor`);
        }
        return ctx.reply(`『 ▶️ 』 *BOT ON*\n\n> Se inició únicamente el sub-bot (+${requested})`);
      }

      if (sender !== self && !mainOwner) {
        return ctx.reply(V.perm.owner(self, 'usar este control'));
      }
      if (action === 'on') {
        return ctx.reply(`『 ✅ 』 *BOT ACTIVO*\n\n> Este sub-bot (+${self}) ya está encendido`);
      }
      await ctx.reply(`『 ⏸️ 』 *BOT OFF*\n\n> Tu sub-bot (+${self}) fue pausado solo para esta sesión\n> Encendelo desde el bot principal con *${prefix}bot on*.`);
      return pauseSubBot(self);
    }

    const numero = mainOwner && requested ? requested : sender;
    if (!/^\d{8,15}$/.test(numero)) return ctx.reply(usage(prefix));

    if (action === 'off') {
      if (!isRunning(numero)) {
        if (!hasSession(numero)) {
          return ctx.reply(
            `『 ℹ️ 』 *BOT OFF*\n\n` +
            `> No hay ningún sub-bot con el número +${numero}\n` +
            `> No se desactivó nada.\n\n` +
            `> ${prefix}bot off <número> — pausar un sub-bot\n` +
            `> ${prefix}bot off todos — pausar todos (solo el dueño principal)`
          );
        }
        return ctx.reply(`『 ℹ️ 』 *BOT OFF*\n\n> El sub-bot (+${numero}) ya estaba apagado\n> _Usá ${prefix}bot on para encenderlo._`);
      }
      await pauseSubBot(numero);
      return ctx.reply(`『 ⏸️ 』 *BOT OFF*\n\n> Se pausó únicamente el sub-bot (+${numero})\n> Los demás sub-bots no fueron afectados.`);
    }

    if (!hasSession(numero)) {
      return ctx.reply(`『 ⚠️ 』 *SIN SESIÓN*\n\n> No existe una sesión guardada para +${numero}. Usá *${prefix}serbot* para vincularlo`);
    }
    if (isRunning(numero)) {
      return ctx.reply(`『 ✅ 』 *BOT ON*\n\n> El sub-bot (+${numero}) ya está activo`);
    }

    const started = startSubBot(numero);
    if (!started) {
      return ctx.reply(`『 ⚠️ 』 *ERROR DE INICIO*\n\n> No se pudo iniciar el sub-bot (+${numero}) por límite de instancias o falta de memoria RAM en el servidor`);
    }

    return ctx.reply(`『 ▶️ 』 *BOT ON*\n\n> Se inició únicamente el sub-bot (+${numero})`);
  });
