import fs from 'fs';
import path from 'path';

const POWERED_BY = 'Powered by: Axelix09';

export const documentCaption = (fileName, caption) => {
  const base = caption ? String(caption).trim() : '';
  if (!base) return POWERED_BY;
  return `${base}\n\n${POWERED_BY}`;
};
