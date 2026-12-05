import { prepareOutboundMedia } from '../../lib/media/outbound-media.js';
import { ZenCommand } from '../../lib/core/factory.js';
import { ZenConfig } from '../../zen.config.js';
import { lux } from '../../lib/services/lux.js';

export const campo = (etiqueta, valor) =>
  valor === undefined || valor === null || valor === '' ? null : `\u2726 *${etiqueta}:* ${valor}`;

export const siNo = (valor) =>
  valor === undefined || valor === null ? null : valor ? '\u2705 S\u00ed' : '\u274c No';

export const crearStalk = ({ comando, aliases = [], emoji, titulo, endpoint, param = 'username', dato, ejemplo, filas, imagen = (d) => d.avatar || d.headshot || d.image || null }) =>
  new ZenCommand(comando)
    .addAlias(...aliases)
    .setCooldown(5)
    .setCategory('tools')
    .setUsage(`<${dato}>`)
    .onExecute(async (ctx) => {
      const valor = ctx.args.join(' ').trim().replace(/^@/, '');
      const prefix = ZenConfig.prefix;

      if (!valor) {
        await ctx.react('\u26a0\ufe0f');
        return ctx.reply(
          `\u300e \u26a0\ufe0f \u300f *DATO REQUERIDO*\n\n` +
          `> Indic\u00e1 ${dato}\n` +
          `> _Ejemplo: ${prefix}${comando} ${ejemplo}_`
        );
      }

      await ctx.react('\u23f3');

      try {
        const d = await lux(`/api/tools/stalk/${endpoint}`, { [param]: valor });
        const caption = `\u300e ${emoji} \u300f *${titulo}*\n\n` + filas(d).filter(Boolean).join('\n');

        await ctx.react('\u2705');

        const foto = imagen(d);
        if (foto) {
          return ctx.sock.sendMessage(ctx.chat, {
            image: await prepareOutboundMedia(foto),
            caption
          }, { quoted: ctx.rawMsg }).catch(() => ctx.reply(caption));
        }
        return ctx.reply(caption);

      } catch (e) {
        await ctx.react('\u274c');
        return ctx.reply(
          `\u300e \u274c \u300f *PERFIL NO ENCONTRADO*\n\n` +
          `> No pude obtener la informaci\u00f3n de *${valor}*` +
          (e?.message ? `\n> ${e.message}` : '')
        );
      }
    });
