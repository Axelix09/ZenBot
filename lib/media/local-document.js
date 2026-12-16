import { createReadStream } from 'node:fs';

export const POWERED_BY = 'Powered by: Axelix y ajá';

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
  const nombre = String(fileName || 'documento').trim() || 'documento';
  let base = String(caption || '').trim();

  if (base.includes(POWERED_BY)) {
    base = base.replace(POWERED_BY, '').trim();
  }

  const partes = [];
  if (base) partes.push(base);
  const nombreVisible = nombre.toLowerCase();
  const baseLower = base.toLowerCase();
  if (!baseLower.includes(nombreVisible) && !baseLower.includes(nombreVisible.replace(/\.[a-z0-9]{1,8}$/i, ''))) {
    partes.push(`📄 *${nombre}*`);
  }
  partes.push(POWERED_BY);
  return partes.join('\n\n');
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
