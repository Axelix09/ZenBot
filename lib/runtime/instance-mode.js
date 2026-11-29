export const INSTANCE_MODE = Object.freeze({
  STANDALONE: 'standalone',
  MANAGED_SUBBOT: 'managed-subbot'
});

export const getInstanceMode = (sock) => {
  const mode = sock?.zenbotInstanceMode;
  return mode === INSTANCE_MODE.STANDALONE || mode === INSTANCE_MODE.MANAGED_SUBBOT
    ? mode
    : null;
};

export const resolveSubBotInstanceMode = ({ instanceMode, source } = {}) => {
  if (instanceMode !== undefined) {
    if (instanceMode !== INSTANCE_MODE.STANDALONE && instanceMode !== INSTANCE_MODE.MANAGED_SUBBOT) {
      throw new TypeError(`instanceMode inválido: ${String(instanceMode)}`);
    }
    return instanceMode;
  }
  return source === 'portal' ? INSTANCE_MODE.MANAGED_SUBBOT : INSTANCE_MODE.STANDALONE;
};
