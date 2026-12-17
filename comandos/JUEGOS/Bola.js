import { ZenCommand } from '../../lib/core/factory.js';
const BOLA = ['Sí, seguro', 'Sin dudas', 'Todo indica que sí', 'Probablemente', 'No lo creo', 'Mis fuentes dicen que no', 'Ni en pedo', 'Muy dudoso', 'Concentrate y preguntá de nuevo', 'No cuentes con eso', 'Podes contar con eso', 'Las señales dicen que sí', 'Ahora no puedo decidir', 'Mejor no te lo digo ahora'];
export default new ZenCommand('bola')
  .addAlias('8ball', 'bola8')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('<pregunta>')
  .onExecute(async (ctx) => {
    const pregunta = ctx.args.join(' ');
    if (!pregunta) return ctx.reply('Hacé una pregunta: bola ¿voy a aprobar?');
    const res = BOLA[Math.floor(Math.random()*BOLA.length)];
    await ctx.react('🎱');
    return ctx.reply(`🎱 ${res}`);
  });
