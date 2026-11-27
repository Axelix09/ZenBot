import { ZenCommand } from '../../lib/core/factory.js';
import { downloadMediaBuffer, stickerFromBuffer } from '../../lib/media/sticker.js';
import {
  MAX_STICKERS,
  albumTracker,
  collectAlbumMedia,
  mediaDelMensaje,
  sendStickerPack
} from '../../lib/media/stickerPack.js';

const leerNombreYAutor = (args) => {
  const texto = (args || []).join(' ').trim();
  if (!texto) return { nombre: null, autor: null };
  const [nombre, ...resto] = texto.split('|');
  return {
    nombre: nombre.trim() || null,
    autor: resto.join('|').trim() || null
  };
};

const convertir = async (ctx, fuente, userName) => {
  const buffer = await downloadMediaBuffer(ctx.sock, { key: fuente.key, message: fuente.message });
  if (!buffer?.length) throw new Error('no pude descargar el archivo');

  if (fuente.tipo === 'stickerMessage') return Buffer.from(buffer);

  return stickerFromBuffer(Buffer.from(buffer), {
    isVideo: fuente.tipo === 'videoMessage',
    userName
  });
};

const enviarSueltos = async (ctx, stickers) => {
  for (const sticker of stickers) {
    try {
      await ctx.sock.sendMessage(ctx.chat, { sticker }, { quoted: ctx.rawMsg });
    } catch (error) {
      console.error(`[pack] No pude mandar un sticker suelto: ${error?.message || error}`);
    }
  }
};

export default new ZenCommand('pack')
  .addAlias('packsticker', 'stickerpack', 'paquete')
  .setCooldown(10)
  .setCategory('convertidores')
  .setUsage('pack Nombre | Autor (respondé a un sticker, imagen, video o álbum)')
  .requireRegistration()
  .onExecute(async (ctx) => {
    const user = await ctx.getUser();
    const userName = user?.name || user?.nickname || ctx.rawMsg?.pushName || 'Usuario';

    const propio = mediaDelMensaje(ctx.rawMsg);
    const fuentes = propio ? [propio] : collectAlbumMedia(ctx.getQuoted());

    if (!fuentes.length) {
      await ctx.react('⚠️');
      return ctx.reply(
        `『 📦 』 *PACK DE STICKERS*\n\n` +
        `> Mandá una imagen, video o sticker con el comando, o respondé a un álbum 😄\n` +
        `> *Ejemplo:* respondé a un álbum con *pack Mi pack | Mi nombre*\n` +
        `> *Nombre y autor son opcionales*`
      );
    }

    const { nombre, autor } = leerNombreYAutor(ctx.args);
    const recortadas = fuentes.slice(0, MAX_STICKERS);
    const sobran = fuentes.length - recortadas.length;

    await ctx.react('⏳');

    const stickers = [];
    let fallidos = 0;

    for (const fuente of recortadas) {
      try {
        stickers.push(await convertir(ctx, fuente, userName));
      } catch (error) {
        fallidos += 1;
        console.error(`[pack] No pude convertir un archivo: ${error?.message || error}`);
      }
    }

    if (!stickers.length) {
      await ctx.react('❌');
      return ctx.reply(
        `『 ❌ 』 *NO PUDE ARMAR EL PACK*\n\n` +
        `> No se pudo convertir ninguno de los archivos 😭\n` +
        `> Para videos necesito *ffmpeg* instalado en el servidor.`
      );
    }

    try {
      const pack = await sendStickerPack(ctx.sock, ctx.chat, {
        stickers,
        nombre: nombre || `Pack de ${userName}`,
        autor: autor || userName,
        quoted: ctx.rawMsg,
        contextInfo: { mentionedJid: [ctx.sender] }
      });

      await ctx.react('✅');

      const extras = [
        fallidos ? `> *Omitidos:* ${fallidos} archivo(s) que no se pudieron convertir` : null,
        sobran ? `> *Omitidos:* ${sobran} sticker(s), el máximo es ${MAX_STICKERS}` : null
      ].filter(Boolean).join('\n');

      return ctx.reply(
        `『 📦 』 *PACK ENVIADO*\n\n` +
        `> *Nombre:* ${pack.nombre}\n` +
        `> *Autor:* ${pack.autor}\n` +
        `> *Stickers:* ${pack.total}` +
        (extras ? `\n${extras}` : '')
      );
    } catch (error) {
      console.error(`[pack] Error al enviar: ${error?.message || error}`);
      await ctx.react('⚠️');
      await ctx.reply(
        `『 ⚠️ 』 *PACK INCOMPLETO*\n\n` +
        `> No pude subir ${error?.parte || 'el pack'} a WhatsApp 😭\n` +
        `> Te mando los ${stickers.length} sticker(s) sueltos igual 👇`
      );
      await enviarSueltos(ctx, stickers);
    }
  });

export const albumTrackerListener = albumTracker;
