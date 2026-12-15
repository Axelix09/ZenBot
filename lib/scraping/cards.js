// ZenBot © Axelix09
// Las tres tarjetas (bienvenida, despedida y nivel) salen del mismo render:
// mismo diseño, mismas fuentes y mismo fondo.
import { renderWelcomeCard, renderLevelCard } from './welcome-card.js';

export async function generateWelcomeCard({ username, group, avatar }) {
  return renderWelcomeCard({ kind: 'welcome', username, group, avatar });
}

export async function generateGoodbyeCard({ username, group, avatar }) {
  return renderWelcomeCard({ kind: 'goodbye', username, group, avatar });
}

export async function generateRankCard({ username, group, avatar, level, xp, maxXp }) {
  return renderLevelCard({
    username,
    group,
    avatar,
    level: Number(level) || 1,
    xp: Number(xp) || 0,
    maxXp: Number(maxXp) || 0,
  });
}
