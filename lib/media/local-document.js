import { createReadStream } from 'node:fs';

export const POWERED_BY = 'Powered by: Axelix09';

export function sanitizeFilename(value) {
  const cleaned = String(value || 'YouTube Media')
    .normalize('NFKC')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 100);
  return cleaned || 'YouTube Media';
}

export function documentCaption(fileName, caption = '') {
  return POWERED_BY;
}

export function createLocalDocument(filePath, { fileName, mimetype, caption } = {}) {
  const content = {
    document: { stream: createReadStream(filePath) },
    fileName,
    mimetype,
    caption: documentCaption(fileName, caption)
  };
  return content;
}
