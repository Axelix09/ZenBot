import { ZenCommand } from '../../lib/core/factory.js';
import { V } from '../../lib/messaging/dialogues.js';
import { ZenConfig } from '../../zen.config.js';
import {
  invalidateAllSubBotGroupPolicies,
  normalizeBotNumber,
  configuredMainNumber
} from '../../lib/runtime/subbot-policy.js';
import { isRunning, isMainOwner, requesterNumber } from '../../lib/services/subbots.js';
import { isMainConnected } from '../../lib/runtime/main-socket.js';
import { shouldReplyToPrimaryChange } from '../../lib/runtime/subbot-policy-decision.js';

const usage = (prefix) =>
  `『 ⚙️ 』 *USO*\n\n> ${prefix}setprimary main\n> ${prefix}setprimary <número-del-sub-bot>\n> ${prefix}setprimary reset\n> También podés responder o mencionar al bot objetivo.`;

const normalizeJid = (value) => {
  const text = String(value || '').trim();
  if (!text) return '';
  const base = text.includes('@') ? text : `${text}@s.whatsapp.net`;
  return base.replace(/:\d+(?=@)/, '').toLowerCase();
};

const isPhoneJid = (jid) => /@(s\.whatsapp\.net|c\.us|hosted)(:|$)/i.test(jid || '');

// Un LID no es un teléfono. Para mencionar a un bot en un grupo con LID hay que
// buscar su JID de teléfono en los alias del socket o en los participantes.
const numberFromJid = async (ctx, jid) => {
  if (!jid) return '';
  const candidates = [jid];
  try { candidates.push(...(ctx.sock.getJidAliases?.(jid) || [])); } catch {}
  try { candidates.push(ctx.sock.resolveJid?.(jid)); } catch {}

  for (const candidate of candidates) {
    const normalized = normalizeJid(candidate);
    if (isPhoneJid(normalized)) {
      const numero = normalizeBotNumber(normalized);
      if (/^\d{8,15}$/.test(numero)) return numero;
    }
  }

  try {
    const metadata = await ctx.sock.groupMetadata(ctx.chat);
    const wanted = normalizeJid(jid);
    for (const participant of metadata?.participants || []) {
      const ids = [participant?.id, participant?.lid, participant?.jid]
        .filter(Boolean)
        .map(normalizeJid);
      if (!ids.includes(wanted)) continue;
      const phone = normalizeBotNumber(participant?.phoneNumber);
      if (/^\d{8,15}$/.test(phone)) return phone;
    }
  } catch {}

  return '';
};

const isAddressedToSocket = async (ctx) => {
  const addressed = [...new Set([
    ...(ctx.mentions || []),
    ctx.quotedParticipant
  ].filter(Boolean))];
  if (!addressed.length) return false;

  const current = ctx.sock.isSubBot
    ? normalizeBotNumber(ctx.sock.subbotNumber)
    : configuredMainNumber();
  const ownJids = [ctx.sock.user?.id, ctx.sock.user?.lid].filter(Boolean).map(normalizeJid);

  for (const candidate of addressed) {
    if (ownJids.includes(normalizeJid(candidate))) return true;
    try {
      const aliases = ctx.sock.getJidAliases?.(candidate) || [];
      if (aliases.some((alias) => ownJids.includes(normalizeJid(alias)))) return true;
    } catch {}
    const numero = await numberFromJid(ctx, candidate);
    if (numero && numero === current) return true;
  }
  return false;
};

// El bot principal puede elegir cualquier primario. Un sub-bot solo puede
// elegirse a sí mismo o devolver el turno al bot principal.
const isControllerSocket = (ctx, target) => {
  if (!ctx.sock.isSubBot) return true;
  if (isMainOwner(requesterNumber(ctx))) return true;
  const self = normalizeBotNumber(ctx.sock.subbotNumber);
  return target === self || target === configuredMainNumber();
};

export default new ZenCommand('setprimary')
  .addAlias('primary', 'primario')
  .setCooldown(2)
  .setCategory('jadibot')
  .requireGroup()
  .setUsage('main | número | reset')
  .onExecute(async (ctx) => {
    const prefix = ZenConfig.prefix;
    const requested = String(ctx.args[0] || '').toLowerCase();
    const main = configuredMainNumber();
    const isReset = ['reset', 'off', 'none', 'ninguno'].includes(requested);
    const mention = (ctx.mentions || [])[0];
    const mentionedNumber = mention ? await numberFromJid(ctx, mention) : '';
    const addressedToCurrent = await isAddressedToSocket(ctx);
    const ownNumber = ctx.sock.isSubBot
      ? normalizeBotNumber(ctx.sock.subbotNumber)
      : main;

    const target = ['main', 'principal'].includes(requested)
      ? main
      : normalizeBotNumber(requested)
        || mentionedNumber
        || (addressedToCurrent ? ownNumber : '');

    const mainOwnerSender = isMainOwner(requesterNumber(ctx));

    const group = await ctx.getGroup();
    if (!group) return ctx.reply('『 ⚠️ 』 No pude cargar la configuración de este grupo.');

    // Si el primario guardado ya no está activo, cualquier admin puede cambiarlo.
    const storedPrimary = normalizeBotNumber(group.primaryBot);
    const primaryActive = !storedPrimary
      || (storedPrimary === main ? isMainConnected() : isRunning(storedPrimary));

    // La respuesta la da un solo bot: el primario activo, o el principal si no hay
    // otro primario activo. Los demás aplican el cambio sin escribir en el grupo.
    const canReply = shouldReplyToPrimaryChange({
      isSubBot: Boolean(ctx.sock.isSubBot),
      ownNumber,
      storedPrimary,
      primaryActive,
      mainConnected: isMainConnected()
    });

    const controller = isReset
      ? (!ctx.sock.isSubBot || mainOwnerSender || !primaryActive)
      : (isControllerSocket(ctx, target) || mainOwnerSender || !primaryActive);

    if (!controller) return;

    if (!(await ctx.isSenderAdmin()) && !mainOwnerSender) {
      return ctx.reply(V.perm.admin('cambiar el bot primario'));
    }

    // Si el grupo ya tiene otro primario activo, un sub-bot distinto no cambia nada
    // (evita respuestas repetidas de varios bots). El dueño principal siempre puede.
    if (!isReset && !mainOwnerSender && ctx.sock.isSubBot
      && storedPrimary && storedPrimary !== ownNumber) {
      return;
    }

    if (isReset) {
      group.primaryBot = null;
      await group.save();
      invalidateAllSubBotGroupPolicies(ctx.chat);
      if (!canReply) return;
      return ctx.reply(
        `『 🔄 』 *PRIMARIO ELIMINADO*\n\n` +
        `> Este cambio solo afecta a este grupo\n` +
        `> Ahora responden todos los bots del grupo.\n` +
        `> _Usá ${prefix}setprimary main para que responda solo el bot principal._`
      );
    }

    if (!target || !/^\d{8,15}$/.test(target)) return ctx.reply(usage(prefix));
    if (target !== main && !isRunning(target)) {
      return ctx.reply(`『 ⚠️ 』 *SUB-BOT NO DISPONIBLE*\n\n> La sesión +${target} no está activa 🫤`);
    }

    group.primaryBot = target;
    await group.save();
    invalidateAllSubBotGroupPolicies(ctx.chat);
    if (!canReply) return;
    const label = target === main ? 'bot principal' : `sub-bot +${target}`;
    return ctx.reply(
      `『 ⭐ 』 *PRIMARIO ASIGNADO*\n\n` +
      `> ${label} será el único que responderá en este grupo\n` +
      `> Los demás bots permanecerán silenciosos.\n` +
      `> _Los otros grupos no cambian._`
    );
  });
