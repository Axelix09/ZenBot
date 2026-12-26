import { ZenCommand } from '../../lib/core/factory.js';

const elegirAlAzar = (lista) => lista[Math.floor(Math.random() * lista.length)];
const mencion = (jid) => `@${String(jid || '').split('@')[0]}`;

const ANIMALES = ['Zorro', 'Halcón', 'Tigre', 'Oso', 'Lobo', 'Búho', 'Pulpo', 'Cóndor', 'Yaguareté', 'Carpincho', 'Pingüino', 'Delfín'];
const ADJETIVOS = ['Veloz', 'Misterioso', 'Furioso', 'Tranquilo', 'Legendario', 'Nocturno', 'Intrépido', 'Sabio', 'Dormilón', 'Imposible', 'Elegante', 'Curioso'];
const BOLA = ['Sí, seguro', 'Sin dudas', 'Todo indica que sí', 'Probablemente', 'No lo creo', 'Mis fuentes dicen que no', 'Ni en pedo', 'Muy dudoso', 'Concentrate y preguntá de nuevo', 'No cuentes con eso', 'Podés contar con eso', 'Las señales dicen que sí', 'Ahora no puedo decidir', 'Mejor no te lo digo ahora'];
const SIGNOS = ['aries', 'tauro', 'geminis', 'cancer', 'leo', 'virgo', 'libra', 'escorpio', 'sagitario', 'capricornio', 'acuario', 'piscis'];
const HOROSCOPO = ['Hoy es un buen día para tomar decisiones.', 'Cuidado con los impulsos; pensá antes de actuar.', 'Una sorpresa agradable llega por mensaje.', 'Tu energía atrae buenas noticias.', 'Evitá discusiones innecesarias hoy.', 'Es momento de descansar y recargar.'];
const TEMAS_TOP = ['más gracioso', 'más dormilón', 'más pro', 'más caótico', 'más wholesome', 'más sospechoso'];
const CHISTES = [
  '¿Qué hace una abeja en el gimnasio? ¡Zum-ba!',
  '¿Por qué los pájaros vuelan al sur? Porque caminando tardarían mucho.',
  '¿Cuál es el colmo de un jardinero? Que su novia se llame Rosa y lo deje plantado.',
  '¿Qué le dice un pez a otro? Nada.',
  '¿Por qué el libro de matemáticas está triste? Porque tiene muchos problemas.'
];
const CONSEJOS = [
  'Tomate un descanso de 5 minutos cada hora de estudio.',
  'Bebé agua antes de tener sed.',
  'Si algo te lleva menos de 2 minutos, hacelo ahora.',
  'Dormir bien mejora la memoria y el humor.',
  'Antes de responder un mensaje enojado, contá hasta 10.'
];
const DATOS = [
  'Las abejas pueden reconocer rostros humanos.',
  'Los pulpos tienen tres corazones.',
  'La Torre Eiffel crece unos 15 cm en verano por dilatación.',
  'Los koalas tienen huellas dactilares casi idénticas a las humanas.',
  'Los flamencos nacen grises; el rosa viene de su alimentación.'
];
const FRASES = [
  'El único modo de hacer un gran trabajo es amar lo que haces. — Steve Jobs',
  'No cuentes los días, haz que los días cuenten. — Muhammad Ali',
  'La vida es lo que pasa mientras estás ocupado haciendo otros planes. — John Lennon',
  'Sé el cambio que quieres ver en el mundo. — Gandhi',
  'No importa lo lento que vayas mientras no te detengas. — Confucio'
];
const VERDADES = [
  '¿Cuál fue tu peor cita?',
  '¿Qué secreto nunca le contaste a nadie?',
  '¿A quién del grupo le mandarías un mensaje ahora mismo?',
  '¿Cuál es tu hábito más raro?',
  '¿Qué harías si fueras invisible por un día?'
];
const RETOS = [
  'Mandá un audio cantando el estribillo de tu canción favorita.',
  'Cambiá tu estado de WhatsApp por una frase que elija el grupo por una hora.',
  'Contá un chiste y que el grupo lo puntúe del 1 al 10.',
  'Mandá tu mejor sticker en los próximos 30 segundos.',
  'Describí tu día usando solo tres emojis.',
  'Hablá como pirata durante los próximos tres mensajes.'
];
const CUMPLIDOS = [
  'Tenés una sonrisa que ilumina el chat.',
  'Sos de las personas que hacen mejor el día.',
  'Tu energía es contagiosa (en el buen sentido).',
  'Tenés un talento natural para hacer reír.',
  'Eres más genial de lo que crees.'
];
const PIROPOS = [
  'Si fueras una fruta serías una fina-manzana.',
  '¿Tienes mapa? Porque me pierdo en tus ojos.',
  'No soy Wi-Fi, pero siento conexión.',
  'Eres como una canción pegadiza: no puedo sacarte de la cabeza.',
  'Tu mirada tiene mejor señal que cualquier Wi-Fi.'
];

export const suerte = new ZenCommand('suerte')
  .addAlias('luck')
  .setCooldown(2)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    const pct = Math.floor(Math.random() * 101);
    await ctx.react('🍀');
    return ctx.reply(`Tu suerte hoy: *${pct}%*`);
  });

export const moneda = new ZenCommand('moneda')
  .addAlias('coin', 'flip')
  .setCooldown(2)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    const res = Math.random() < 0.5 ? 'Cara' : 'Cruz';
    await ctx.react('🪙');
    return ctx.reply(`*MONEDA*\n\n> Resultado: *${res}*`);
  });

export const calificar = new ZenCommand('calificar')
  .addAlias('rate')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('<algo>')
  .onExecute(async (ctx) => {
    const texto = ctx.args.join(' ').slice(0, 80);
    if (!texto) return ctx.reply('Uso: calificar mi nuevo peinado');
    const nota = (Math.random() * 10).toFixed(1);
    await ctx.react('⭐');
    return ctx.reply(`"${texto}"\nLe pongo un *${nota}/10*`);
  });

export const elegir = new ZenCommand('elegir')
  .addAlias('choose', 'pick')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('<op1>, <op2>, ...')
  .onExecute(async (ctx) => {
    const opciones = ctx.args.join(' ').split(/,|\||\bo\b/i).map((s) => s.trim()).filter(Boolean);
    if (opciones.length < 2) return ctx.reply('Dame al menos 2 opciones separadas por coma: elegir pizza, sushi');
    await ctx.react('🤔');
    return ctx.reply(`Elijo: *${elegirAlAzar(opciones)}*`);
  });

export const numero = new ZenCommand('numero')
  .addAlias('randomnum')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('[min] [max]')
  .onExecute(async (ctx) => {
    const min = parseInt(ctx.args[0]) || 1;
    const max = parseInt(ctx.args[1]) || 100;
    const n = Math.floor(Math.random() * (max - min + 1)) + min;
    await ctx.react('🔢');
    return ctx.reply(`Número: *${n}* (${min}-${max})`);
  });

export const quien = new ZenCommand('quien')
  .addAlias('who')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('<pregunta>')
  .onExecute(async (ctx) => {
    const pregunta = ctx.args.join(' ') || 'la culpa';
    const miembros = ctx.isGroup ? (ctx.groupMembers || []) : [ctx.sender];
    const elegido = miembros.length ? elegirAlAzar(miembros) : ctx.sender;
    await ctx.react('👤');
    return ctx.reply(`Para "${pregunta}": ${mencion(elegido)}`, { mentions: [elegido] });
  });

export const apodo = new ZenCommand('apodo')
  .addAlias('alias')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('[@user]')
  .onExecute(async (ctx) => {
    const target = ctx.mentioned?.[0] || ctx.sender;
    const apodo = `el ${elegirAlAzar(ANIMALES)} ${elegirAlAzar(ADJETIVOS)}`;
    await ctx.react('🏷️');
    return ctx.reply(`${mencion(target)} ahora es *${apodo}*`, { mentions: [target] });
  });

export const bola = new ZenCommand('bola')
  .addAlias('8ball', 'bola8')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('<pregunta>')
  .onExecute(async (ctx) => {
    if (!ctx.args.join(' ')) return ctx.reply('Hacé una pregunta: bola ¿voy a aprobar?');
    await ctx.react('🎱');
    return ctx.reply(elegirAlAzar(BOLA));
  });

export const dado = new ZenCommand('dado')
  .addAlias('dice', 'roll')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('[cantidad de caras]')
  .onExecute(async (ctx) => {
    const caras = Math.min(Math.max(parseInt(ctx.args[0]) || 6, 2), 100);
    const resultado = Math.floor(Math.random() * caras) + 1;
    await ctx.react('🎲');
    return ctx.reply(`*DADO*\n\n> Tiraste un dado de *${caras}* caras\n> Resultado: *${resultado}*`);
  });

export const horoscopo = new ZenCommand('horoscopo')
  .addAlias('zodiaco')
  .setCooldown(3)
  .setCategory('Juegos')
  .setUsage('<signo>')
  .onExecute(async (ctx) => {
    const signo = (ctx.args[0] || '').toLowerCase();
    if (!SIGNOS.includes(signo)) return ctx.reply(`Signos: ${SIGNOS.join(', ')}`);
    await ctx.react('🔮');
    return ctx.reply(`*${signo}*: ${elegirAlAzar(HOROSCOPO)}`);
  });

export const top = new ZenCommand('top')
  .addAlias('ranking')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('<tema>')
  .onExecute(async (ctx) => {
    const tema = ctx.args.join(' ') || elegirAlAzar(TEMAS_TOP);
    const miembros = (ctx.groupMembers || []).slice().sort(() => 0.5 - Math.random()).slice(0, 5);
    if (!miembros.length) return ctx.reply('Usá esto en un grupo para armar un top.');
    const lines = [`*Top 5 ${tema}*`, ...miembros.map((m, i) => `${i + 1}. ${mencion(m)}`)];
    await ctx.react('🏆');
    return ctx.reply(lines.join('\n'), { mentions: miembros });
  });

export const chiste = new ZenCommand('chiste')
  .addAlias('joke')
  .setCooldown(2)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    await ctx.react('😂');
    return ctx.reply(elegirAlAzar(CHISTES));
  });

export const consejo = new ZenCommand('consejo')
  .addAlias('tip')
  .setCooldown(3)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    await ctx.react('💡');
    return ctx.reply(`*Consejo:* ${elegirAlAzar(CONSEJOS)}`);
  });

export const dato = new ZenCommand('dato')
  .addAlias('fact')
  .setCooldown(3)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    await ctx.react('🧠');
    return ctx.reply(`*Dato:* ${elegirAlAzar(DATOS)}`);
  });

export const frase = new ZenCommand('frase')
  .addAlias('quote')
  .setCooldown(3)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    await ctx.react('💬');
    return ctx.reply(elegirAlAzar(FRASES));
  });

export const verdad = new ZenCommand('verdad')
  .addAlias('truth')
  .setCooldown(5)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    await ctx.react('🤫');
    return ctx.reply(`*Verdad:* ${elegirAlAzar(VERDADES)}`);
  });

export const reto = new ZenCommand('reto')
  .addAlias('challenge')
  .setCooldown(5)
  .setCategory('Juegos')
  .onExecute(async (ctx) => {
    await ctx.react('🎯');
    return ctx.reply(`*Reto:* ${elegirAlAzar(RETOS)}`);
  });

export const cumplido = new ZenCommand('cumplido')
  .addAlias('compliment')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('[@user]')
  .onExecute(async (ctx) => {
    const target = ctx.mentioned?.[0] || ctx.sender;
    await ctx.react('💖');
    return ctx.reply(`${mencion(target)}: ${elegirAlAzar(CUMPLIDOS)}`, { mentions: [target] });
  });

export const piropo = new ZenCommand('piropo')
  .addAlias('flirt')
  .setCooldown(2)
  .setCategory('Juegos')
  .setUsage('[@user]')
  .onExecute(async (ctx) => {
    const target = ctx.mentioned?.[0] || ctx.sender;
    await ctx.react('😘');
    return ctx.reply(`${mencion(target)}: ${elegirAlAzar(PIROPOS)}`, { mentions: [target] });
  });

export default suerte;
