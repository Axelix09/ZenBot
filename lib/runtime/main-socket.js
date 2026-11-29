let mainLauncher = null;

export const setMainLauncher = (launcher) => {
  mainLauncher = launcher ?? null;
};

export const isMainConnected = () => Boolean(mainLauncher?.isOpen);
