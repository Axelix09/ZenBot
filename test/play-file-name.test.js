import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { estilizarContenido } from '../lib/messaging/text.js';
import { createLocalDocument, sanitizeFilename } from '../lib/media/local-document.js';
import { getStream } from 'baileys';

test('el nombre adjunto no contiene separadores ni caracteres de control', () => {
  const safe = sanitizeFilename('../música:test\n.mp3');
  assert.equal(safe, '..músicatest.mp3');
  assert.equal(/[\\/:*?"<>\u0000-\u001f]/.test(safe), false);
});

test('un nombre vacío obtiene un fallback legible', () => {
  assert.equal(sanitizeFilename('   '), 'YouTube Media');
});

test('Play crea el documento desde tmp y el estilizador conserva su stream, sin URL', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'zenbot-play-test-'));
  const filePath = path.join(dir, 'media.mp4');
  const expected = Buffer.from('contenido multimedia temporal');
  await fs.writeFile(filePath, expected);
  let stream;
  try {
    const content = createLocalDocument(filePath, {
      fileName: 'video.mp4',
      mimetype: 'video/mp4',
      caption: 'Prueba'
    });
    stream = content.document.stream;
    assert.equal('url' in content.document, false);
    const styled = estilizarContenido(content);
    assert.equal(styled.document.stream, stream);
    const baileysMedia = await getStream(styled.document);
    assert.equal(baileysMedia.type, 'readable');
    const chunks = [];
    for await (const chunk of baileysMedia.stream) chunks.push(chunk);
    assert.deepEqual(Buffer.concat(chunks), expected);
  } finally {
    stream?.destroy();
    await fs.rm(dir, { recursive: true, force: true });
  }
});
