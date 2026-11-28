import { createReadStream } from 'node:fs';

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

export function createLocalDocument(filePath, { fileName, mimetype, caption } = {}) {
  const content = {
    document: { stream: createReadStream(filePath) },
    fileName,
    mimetype
  };
  if (caption) content.caption = caption;
  return content;
}
