import { POWERED_BY } from '../../lib/media/local-document.js';
import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { bookSearch, bookInfo } from '../../lib/scraping/books.js';
import { downloadToFile } from '../../lib/runtime/download-file.js';
import { mkdirSync } from 'fs';
import { rm } from 'fs/promises';
import { join } from 'path';
import { randomUUID } from 'crypto';

const TMP_DIR = join(process.cwd(), 'tmp', 'libros');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const VIGENCIA_MS = 10 * 60 * 1000;
const MAX_RESULTADOS = 5;

const ultimas = new Map();

const clave = (ctx) => ctx.sender ? `${ctx.chat}:${ctx.sender}` : ctx.chat;

const esUrlLibro = (texto) => /^(https?:\/\/(?:[\w-]+\.)?lectulandia\.co\/\S+)(?:\s+(pdf|epub))?$/i.test(texto);

const guardar = (ctx, resultados) => {
  ultimas.set(clave(ctx), { resultados, hasta: Date.now() + VIGENCIA_MS });
  if (ultimas.size > 500) ultimas.clear();
};

const elegida = (ctx, numero) => {
  const guardado = ultimas.get(clave(ctx));
  if (!guardado || guardado.hasta < Date.now()) return null;
  return guardado.resultados[numero - 1] || null;
};

async function downloadLibro(url, destPath) {
  mkdirSync(join(destPath, '..'), { recursive: true });
  const { size } = await downloadToFile(url, destPath, {
    headers: { 'Referer': 'https://www.lectulandia.co/', 'Accept': '*/*' },
    timeoutMs: 300000,
    userAgent: UA
  });
  if (size < 1000) throw new Error(`Archivo inválido (${size} bytes)`);
  return size;
}

function ficha(info, formato) {
  return `📚 *${info.title}*\n` +
    (info.author ? `‣ *Autor:* ${info.author}\n` : '') +
    (info.genre ? `‣ *Género:* ${info.genre}\n` : '') +
    (info.year ? `‣ *Año:* ${info.year}\n` : '') +
    `‣ *Formato:* ${formato.toUpperCase()}`;
}

export default new ZenCommand('libro')
  .setCooldown(10)
  .setCategory('Descargas')
  .addAlias('libros', 'book', 'books')
  .setUsage('<título|número|url> [pdf|epub]')
  .onExecute(async (ctx) => {
    const query = ctx.args.join(' ').trim();

    if (!query) {
      await ctx.react('📚');
      return ctx.reply(
        `📚 *LIBROS*\n\n` +
        `‣ *Uso:* ${ZenConfig.prefix}${ctx.commandName} <título> [pdf|epub]\n` +
        `> _Ejemplo: ${ZenConfig.prefix}${ctx.commandName} el principito_\n` +
        `> _O elegí un número de una búsqueda reciente: ${ZenConfig.prefix}${ctx.commandName} 1 epub_`
      );
    }

    const chatId = ctx.chat;
    await ctx.react('⏳');
    const tmpPath = join(TMP_DIR, randomUUID());

    try {
      let info = null;
      let formato = 'pdf';

      const sel = /^([1-5])(?:\s+(pdf|epub))?$/i.exec(query);
      if (sel) {
        const libro = elegida(ctx, Number(sel[1]));
        if (!libro) {
          await ctx.react('❌');
          return ctx.reply(`『 ⚠️ 』 *SIN BÚSQUEDA RECIENTE*\n\n> No tengo una búsqueda reciente tuya. Buscá primero por título o autor.`);
        }
        formato = sel[2]?.toLowerCase() || 'pdf';
        info = await bookInfo(libro.url);
      } else if (esUrlLibro(query)) {
        const match = /^(https?:\/\/\S+?)(?:\s+(pdf|epub))?$/i.exec(query);
        formato = match[2]?.toLowerCase() || 'pdf';
        info = await bookInfo(match[1]);
      } else {
        const results = await bookSearch(query, MAX_RESULTADOS).catch(() => []);

        if (!results.length) {
          await ctx.react('❌');
          return ctx.reply(`『 ⚠️ 』 *SIN RESULTADOS*\n\n> No encontré libros para: *${query}* 😕 Probá con otro título o autor.`);
        }

        guardar(ctx, results);

        const lineas = results.map((b, i) =>
          `> ${i + 1}. ${b.title} — ${b.author}${b.genre ? ` · ${b.genre}` : ''}`
        );

        await ctx.react('✅');

        return ctx.reply(
          `📚 *LIBROS*\n\n` +
          `‣ *Búsqueda:* ${query.slice(0, 60)}\n\n` +
          lineas.join('\n') + `\n\n` +
          `> _Elegí uno con ${ZenConfig.prefix}${ctx.commandName} 1 (o ${ZenConfig.prefix}${ctx.commandName} 1 epub) · vale 10 min_`
        );
      }

      const dl = info.download || {};
      const ext = formato === 'epub'
        ? (dl.epub ? 'epub' : dl.pdf ? 'pdf' : null)
        : (dl.pdf ? 'pdf' : dl.epub ? 'epub' : null);

      if (!ext) {
        await ctx.react('❌');
        return ctx.reply(`『 ⚠️ 』 *SIN DESCARGA*\n\n> No encontré enlaces de descarga para este libro.`);
      }

      const urlArchivo = dl[ext];
      const destPath = `${tmpPath}.${ext}`;
      const nombre = `${info.title}`.replace(/[\\/:*?"<>|]/g, '').slice(0, 80) || 'libro';
      const mimetype = ext === 'epub' ? 'application/epub+zip' : 'application/pdf';

      await ctx.sock.sendMessage(chatId, {
        image: await prepareOutboundMedia(info.thumb || 'https://lectulandia.co/favicon.ico'),
        caption: ficha(info, ext)
      }, { quoted: ctx.rawMsg });

      await downloadLibro(urlArchivo, destPath);

      await ctx.sock.sendMessage(chatId, {
        document: await prepareOutboundMedia(destPath),
        mimetype,
        fileName: `${nombre}.${ext}`,
        caption: POWERED_BY
      }, { quoted: ctx.rawMsg });

      await ctx.react('✅');
      return;

    } catch (e) {
      await ctx.react('❌');
      return ctx.reply(`『 ❌ 』 *ERROR DE DESCARGA*\n\n> No pude descargar ese libro 😵 Probá de nuevo.`);
    } finally {
      await rm(`${tmpPath}.pdf`, { force: true }).catch(() => {});
      await rm(`${tmpPath}.epub`, { force: true }).catch(() => {});
    }
  });
