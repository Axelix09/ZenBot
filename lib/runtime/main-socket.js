let mainLauncher = null;

const digitsOf = (value) => String(value || '').split('@')[0].split(':')[0].replace(/\D/g, '');

export const setMainLauncher = (launcher) => {
  mainLauncher = launcher ?? null;
};

export const isMainConnected = () => Boolean(mainLauncher?.isOpen);

export const mainIdentityJids = () => (mainLauncher?.sock
  ? [mainLauncher.sock.user?.id, mainLauncher.sock.user?.lid].filter(Boolean)
  : []);

export const liveMainNumber = () => {
  if (!mainLauncher?.isOpen) return '';
  return digitsOf(mainLauncher.sock?.user?.id);
};
