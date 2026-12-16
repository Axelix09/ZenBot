import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const DEFAULT_AVATAR_IMAGE = path.join(ROOT, 'assets', 'perfil', 'avatar-default.jpg');

// Baileys expone sock.profilePictureUrl(jid, type) con type 'preview' (baja resolución)
// o 'image' (alta resolución). Internamente hace un IQ a w:profile:picture.
// Probamos el JID y sus alias (LID/PN) porque a veces solo uno responde.
export async function getProfilePictureUrl(sock, jid, { type = 'image', timeoutMs = 10000 } = {}) {
  if (!sock || !jid) return null;

  const candidatos = new Set([jid]);
  try {
    for (const alias of sock.getJidAliases?.(jid) || []) candidatos.add(alias);
  } catch {}
  try {
    const resuelto = sock.resolveJid?.(jid);
    if (resuelto) candidatos.add(resuelto);
  } catch {}

  for (const candidato of candidatos) {
    for (const tipo of [...new Set([type, 'image', 'preview'])]) {
      try {
        if (typeof sock.profilePictureUrl === 'function') {
          const url = await sock.profilePictureUrl(candidato, tipo, timeoutMs);
          if (url) return url;
        }
      } catch {}
      try {
        const url = await sock.profile?.pictureUrl?.(candidato, tipo);
        if (url) return url;
      } catch {}
    }
  }
  return null;
}

export async function getProfileImage(sock, jid, options = {}) {
  const url = await getProfilePictureUrl(sock, jid, options).catch(() => null);
  return url || DEFAULT_AVATAR_IMAGE;
}
