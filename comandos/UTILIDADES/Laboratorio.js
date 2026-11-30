import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { audioOpusDesdeMedia } from '../../lib/media/audioSticker.js';
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const IMAGEN_TEST = 'https://i.ytimg.com/vi/gset79KMmt0/mqdefault.jpg';

const ownerJid = () => `${String(ZenConfig.ownerNumbers[0] || '').replace(/[^0-9]/g, '')}@s.whatsapp.net`;

const generarTono = () => new Promise((resolve, reject) => {
  const salida = join(tmpdir(), `lab-tono-${Date.now()}.wav`);
  const child = spawn('ffmpeg', ['-f', 'lavfi', '-i', 'sine=frequency=520:duration=2', '-ar', '44100', '-ac', '1', '-y', salida], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  child.on('error', reject);
  child.on('close', async (code) => {
    if (code !== 0) return reject(new Error(String(stderr).trim().split('\n').filter(Boolean).pop() || 'ffmpeg fallo'));
    try {
      resolve(await fs.readFile(salida));
    } finally {
      fs.unlink(salida).catch(() => {});
    }
  });
});

const descargarImagen = async (ctx) => {
  try {
    const buffer = await ctx.downloadBuffer(IMAGEN_TEST, { timeout: 15000 });
    if (buffer?.length) return buffer;
  } catch {}
  return null;
};

const TESTS = {
  react: async (ctx) => {
    const sock = ctx.sock;
    const sent = await sock.sendMessage(ctx.chat, { text: '🧪 Este mensaje va a recibir una reacción mía...' });
    await sleep(1200);
    await sock.sendReaction(ctx.chat, sent.key, '🧪');
    return 'reacción enviada sobre un mensaje propio';
  },

  mention: async (ctx) => {
    const jid = ownerJid();
    const numero = jid.split('@')[0];
    await ctx.sock.sendMessage(ctx.chat, {
      text: `🧪 Test de menciones: hola @${numero}, ¿viste esto invisible? 👀`,
      mentions: [jid]
    });
    return 'mención embebida en el texto';
  },

  poll: async (ctx) => {
    await ctx.sock.sendMessage(ctx.chat, {
      poll: {
        name: '🧪 ¿Qué test del laboratorio te gustó más?',
        values: ['Edit ✏️', 'View-once 👁️', 'Nota de voz 🎙️', 'Canal 📢'],
        selectableCount: 1
      }
    });
    return 'encuesta con 4 opciones';
  },

  edit: async (ctx) => {
    const sock = ctx.sock;
    const sent = await sock.sendMessage(ctx.chat, { text: '⏳ Editando en 2 segundos...' });
    await sleep(2000);
    await sock.sendMessage(ctx.chat, { text: '✏️ ¡Mensaje editado! Si leés esto, la edición funcionó.', edit: sent.key });
    return 'mensaje editado en vivo';
  },

  delete: async (ctx) => {
    const sock = ctx.sock;
    const sent = await sock.sendMessage(ctx.chat, { text: '💣 Este mensaje se autodestruirá en 3 segundos...' });
    await sleep(3000);
    await sock.sendMessage(ctx.chat, { delete: sent.key });
    return 'mensaje borrado por el bot';
  },

  location: async (ctx) => {
    await ctx.sock.sendMessage(ctx.chat, {
      location: {
        degreesLatitude: -34.6037,
        degreesLongitude: -58.3816,
        name: 'Obelisco 🗼',
        address: 'Av. 9 de Julio, Buenos Aires'
      }
    });
    return 'ubicación estática con nombre';
  },

  contact: async (ctx) => {
    const numero = ownerJid().split('@')[0];
    const vcard = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:ZenBot Lab 🧪',
      'N:;ZenBot Lab;;;',
      `TEL;type=CELL;type=VOICE;waid=${numero}:+${numero}`,
      'END:VCARD'
    ].join('\n');
    await ctx.sock.sendMessage(ctx.chat, {
      contacts: { displayName: 'ZenBot Lab 🧪', contacts: [{ vcard }] }
    });
    return 'tarjeta de contacto vCard';
  },

  viewonce: async (ctx) => {
    const imagen = await descargarImagen(ctx);
    if (!imagen) throw new Error('no pude descargar la imagen de prueba');
    await ctx.sock.sendMessage(ctx.chat, {
      image: imagen,
      caption: '👁️ Esta imagen solo se ve UNA vez',
      viewOnce: true
    });
    return 'imagen de una sola vez';
  },

  doc: async (ctx) => {
    const thumbnail = await descargarImagen(ctx);
    const contenido = Buffer.from(`Laboratorio de mensajes ZenBot\nFecha: ${new Date().toISOString()}\n\nSi leés esto dentro del archivo, el envío de documentos con miniatura funciona.\n`);
    await ctx.sock.sendMessage(ctx.chat, {
      document: contenido,
      mimetype: 'text/plain',
      fileName: 'zenbot-laboratorio.txt',
      ...(thumbnail ? { jpegThumbnail: thumbnail } : {})
    });
    return 'documento con miniatura';
  },

  ptt: async (ctx) => {
    const tono = await generarTono();
    const { audio } = await audioOpusDesdeMedia(tono, { ext: '.wav', duracion: 2 });
    await ctx.sock.sendMessage(ctx.chat, {
      audio,
      ptt: true,
      mimetype: 'audio/ogg; codecs=opus'
    });
    return 'nota de voz generada en vivo (tono de 2s)';
  },

  ephemeral: async (ctx) => {
    await ctx.sock.sendMessage(ctx.chat, {
      text: '👻 Este mensaje desaparece en 1 minuto (expiración efímera forzada).'
    }, { ephemeralExpiration: 60 });
    return 'mensaje con expiración de 60 segundos';
  },

  channel: async (ctx) => {
    const jid = ZenConfig.newsletterJid;
    if (!jid || !String(jid).endsWith('@newsletter')) throw new Error('newsletterJid no configurado en zen.config');
    await ctx.sock.sendMessage(jid, {
      text: '🧪 *Test del laboratorio*\n\nSi leés esto en el canal, el posteo directo a canal funcionó ✅'
    });
    return 'posteo directo al canal';
  }
};

const ORDEN = ['react', 'mention', 'poll', 'edit', 'delete', 'location', 'contact', 'viewonce', 'doc', 'ptt', 'ephemeral', 'channel'];

export default new ZenCommand('lab')
  .addAlias('laboratorio', 'tests')
  .setCooldown(3)
  .setCategory('tools')
  .requireOwner()
  .setHidden(true)
  .setUsage('.lab [test|all]')
  .onExecute(async (ctx) => {
    const pedido = String(ctx.args[0] || '').toLowerCase();

    if (!pedido) {
      return ctx.reply(
        `『 🧪 』*LABORATORIO DE MENSAJES*\n\n` +
        `> Tipos de mensaje que puedo probar en este chat:\n\n` +
        ORDEN.map((nombre) => `  ⋆｡˚ ☁︎ \`.lab ${nombre}\``).join('\n') +
        `\n  ⋆｡˚ ☁︎ \`.lab all\` — la batería completa\n\n` +
        `> Cada test manda un mensaje real por Baileys crudo.`
      );
    }

    if (pedido === 'all') {
      await ctx.react('🧪');
      const resultados = [];
      for (const nombre of ORDEN) {
        try {
          await TESTS[nombre](ctx);
          resultados.push(`  ✅ ${nombre}`);
        } catch (error) {
          resultados.push(`  ❌ ${nombre} — ${String(error?.message || error).slice(0, 80)}`);
        }
        await sleep(800);
      }
      const ok = resultados.filter((linea) => linea.startsWith('  ✅')).length;
      return ctx.reply(
        `『 🧪 』*LABORATORIO — BATERÍA COMPLETA*\n\n` +
        `${resultados.join('\n')}\n\n` +
        `> Resultado: *${ok}/${ORDEN.length}* tests OK`
      );
    }

    const test = TESTS[pedido];
    if (!test) {
      await ctx.react('❓');
      return ctx.reply(`『 🧪 』\`${pedido}\` no existe. Usá \`.lab\` para ver la lista.`);
    }

    try {
      await test(ctx);
      await ctx.react('✅');
      await ctx.reply(`『 🧪 』Test *${pedido}* ejecutado — revisá arriba 👆`);
    } catch (error) {
      await ctx.react('❌');
      await ctx.reply(`『 🧪 』Test *${pedido}* falló:\n> ${String(error?.message || error).slice(0, 200)}`);
    }
  });
