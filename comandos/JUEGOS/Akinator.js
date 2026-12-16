import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { getAkinatorClient } from '../../lib/scraping/dk/akinator.js';

const sesiones = new Map();

const MAP = {
  'y': 0, 'si': 0, 'sí': 0, 's': 0, 'yes': 0, '1': 0,
  'n': 1, 'no': 1, '2': 1,
  'idk': 2, 'nose': 2, 'no se': 2, 'ns': 2, '3': 2,
  'p': 3, 'probablemente': 3, 'probable': 3, '4': 3,
  'pn': 4, 'probablemente no': 4, '5': 4
};

const pref = () => ZenConfig.prefix;

const pregunta = (aki) => (
  `🎩 *Akinator*\n\n` +
  `❓ ${aki.question}\n\n` +
  `📊 Progreso: ${Number(aki.progression || 0).toFixed(1)}%\n\n` +
  `Respondé con:\n` +
  `• *y* — Sí\n` +
  `• *n* — No\n` +
  `• *idk* — No sé\n` +
  `• *p* — Probablemente\n` +
  `• *pn* — Probablemente no\n` +
  `• *continuar* — Otra adivinanza\n\n` +
  `Para cancelar: ${pref()}akinator stop`
);

export default new ZenCommand('akinator')
  .addAlias('aki')
  .setCooldown(1)
  .setCategory('Juegos')
  .setUsage('[start|stop|y|n|idk|p|pn|continuar]')
  .onExecute(async (ctx) => {
    const key = ctx.sender;
    const primero = String(ctx.args[0] || '').trim().toLowerCase();

    if (!primero || primero === 'start' || primero === 'iniciar') {
      if (sesiones.has(key)) return ctx.reply(`Ya hay un juego activo. Usá *${pref()}akinator stop* para cancelar.`);
      try {
        const AkinatorClient = await getAkinatorClient();
        const aki = new AkinatorClient({ language: 'es', theme: 1 });
        await aki.start();
        sesiones.set(key, aki);
        await ctx.react('🎩');
        return ctx.reply(pregunta(aki));
      } catch (e) {
        await ctx.react('❌');
        return ctx.reply(`❌ No pude iniciar Akinator: ${e?.message || e}`);
      }
    }

    if (primero === 'stop' || primero === 'cancelar') {
      sesiones.delete(key);
      await ctx.react('👋');
      return ctx.reply('👋 Juego cancelado.');
    }

    const aki = sesiones.get(key);
    if (!aki) {
      return ctx.reply(`No hay juego activo. Iniciá con *${pref()}akinator start*`);
    }

    try {
      if (primero === 'continuar' || primero === 'otra' || primero === 'otro') {
        await aki.continue();
        return ctx.reply(pregunta(aki));
      }

      const valor = MAP[primero];
      if (valor === undefined) {
        return ctx.reply(`Respuesta inválida: "${primero}". Usá *y* / *n* / *idk* / *p* / *pn*`);
      }

      const r = await aki.answer(valor);
      if (r?.won) {
        const win = aki.winResult || {};
        sesiones.delete(key);
        await ctx.react('🎉');
        return ctx.reply(
          `🎉 *¡Adiviné!*\n\n` +
          `🎭 *${win.name || 'Desconocido'}*\n` +
          `📝 ${win.description || 'N/A'}\n` +
          `📊 Progreso: ${Number(aki.progression || 0).toFixed(1)}%\n\n` +
          `Volvé a jugar con *${pref()}akinator start*`
        );
      }
      return ctx.reply(pregunta(aki));
    } catch (e) {
      sesiones.delete(key);
      await ctx.react('❌');
      return ctx.reply(`❌ ${e?.message || 'Akinator se trabó. Iniciá otra vez.'}`);
    }
  });
