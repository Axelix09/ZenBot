import { INSTANCE_MODE } from '../runtime/instance-mode.js';

export async function handleCodeCommand(ctx, deps) {
  if (!deps || typeof deps !== 'object') throw new TypeError('handleCodeCommand requiere dependencias del runtime.');
  const mode = deps.getInstanceMode(ctx.sock);

  if (mode === INSTANCE_MODE.MANAGED_SUBBOT) {
    return ctx.reply(
      `『 ✦ 』 *TU PROPIO ZENBOT*\n\n` +
      `> Podés crear y vincular tu propio sub-bot desde el portal oficial.\n\n` +
      `> 🔗 ${deps.portalUrl()}\n\n` +
      `> Ingresá tu número con código de país, pedí tu código\n` +
      `> de vinculación y seguí los pasos que te muestra la web.\n` +
      `> Es un sub-bot por número y se administra desde el portal.`
    );
  }

  if (mode !== INSTANCE_MODE.STANDALONE) {
    return ctx.reply('『 ⚠️ 』 No pude identificar el modo de esta instancia; no inicié ninguna vinculación.');
  }

  const sender = deps.requesterNumber(ctx);
  const requested = deps.digits(ctx.args?.[0]);
  const unresolved = !sender;
  const number = (deps.isMainOwner(sender) || unresolved) && requested ? requested : sender;
  if (!/^\d{8,15}$/.test(number)) {
    if (unresolved) {
      return ctx.reply(
        `『 ⚠️ 』 *NÚMERO NO DETECTADO*\n\n` +
        `> Escribí tu número con código de país, sin + ni espacios:\n` +
        `> *.code 5491112345678*`
      );
    }
    return ctx.reply(
      `『 ⚠️ 』 *NÚMERO NO VÁLIDO*\n\n` +
      `> No pude leer tu número de WhatsApp. Si sos el propietario, indicá el número después de *.code*.`
    );
  }

  const mainNumbers = new Set([
    deps.digits(ctx.sock?.user?.id),
    deps.digits(ctx.sock?.user?.lid),
    deps.digits(deps.mainNumber())
  ].filter(Boolean));
  if (mainNumbers.has(number)) {
    return ctx.reply('『 ⚠️ 』 Ese número ya es el bot principal; no voy a crear una segunda sesión para la misma cuenta.');
  }
  if (deps.isRunning(number)) {
    return ctx.reply(`『 ⚠️ 』 *SESIÓN ACTIVA*\n\n> Ya hay un sub-bot funcionando para +${number}.`);
  }
  if (deps.countRunning() >= deps.getLimit()) {
    return ctx.reply(`『 ❌ 』 *LÍMITE ALCANZADO*\n\n> Esta instalación alcanzó su límite de sub-bots (${deps.getLimit()}).`);
  }

  const reconnecting = deps.hasSession(number);
  await ctx.react('🤖');
  const entry = deps.startSubBot(number, {
    onCode: async (formatted) => ctx.reply(
      `『 🔐 』 *CÓDIGO REAL DE VINCULACIÓN*\n\n` +
      `> Abrí WhatsApp → Dispositivos vinculados → Vincular con número de teléfono.\n` +
      `> Ingresá este código: *${formatted}*\n\n` +
      `> El código es temporal; no lo compartas con nadie.`
    ),
    onOpen: () => ctx.reply(
      reconnecting
        ? `『 ✅ 』 *SUB-BOT ACTIVO*\n\n> La sesión guardada de +${number} ya está operando.`
        : `『 ✅ 』 *CONEXIÓN EXITOSA*\n\n> El sub-bot +${number} ya quedó vinculado y activo.`
    ),
    onExpire: () => ctx.reply(`『 ⏳ 』 *CÓDIGO VENCIDO*\n\n> Volvé a usar *.code* para generar uno nuevo.`),
    onClosed: (reason) => ctx.reply(
      `『 ⚠️ 』 *SESIÓN CERRADA*\n\n> No se pudo mantener la sesión de +${number}. Motivo: ${reason}`
    )
  }, {
    instanceMode: deps.standaloneMode,
    source: 'local'
  });

  if (!entry) {
    return ctx.reply('『 ⚠️ 』 Esta instalación no tiene recursos disponibles para iniciar otro sub-bot.');
  }
  return ctx.reply(
    reconnecting
      ? `『 ♻️ 』 *RECONECTANDO*\n\n> Iniciando la sesión guardada de +${number}.`
      : `『 ⏳ 』 *GENERANDO CÓDIGO*\n\n> Baileys está solicitando un código nuevo de WhatsApp para +${number}.`
  );
}
