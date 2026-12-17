import { ZenCommand } from '../../lib/core/factory.js';
const SIGNOS = ['aries','tauro','geminis','cancer','leo','virgo','libra','escorpio','sagitario','capricornio','acuario','piscis'];
const MENSAJES = ['Hoy es un buen día para tomar decisiones.', 'Cuidado con los impulsos; pensá antes de actuar.', 'Una sorpresa agradable llega por mensaje.', 'Tu energía atrae buenas noticias.', 'Evitá discusiones innecesarias hoy.', 'Es momento de descansar y recargar.'];
export default new ZenCommand('horoscopo')
  .addAlias('zodiaco')
  .setCooldown(3)
  .setCategory('Juegos')
  .setUsage('<signo>')
  .onExecute(async (ctx) => {
    const signo = (ctx.args[0] || '').toLowerCase();
    if (!SIGNOS.includes(signo)) return ctx.reply(`Signos: ${SIGNOS.join(', ')}`);
    const m = MENSAJES[Math.floor(Math.random()*MENSAJES.length)];
    await ctx.react('🔮');
    return ctx.reply(`🔮 *${signo}*: ${m}`);
  });
