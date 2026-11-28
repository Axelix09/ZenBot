import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { estilizarContenido } from '../lib/messaging/text.js';

test('estilizarContenido conserva el stream local anidado en el documento', () => {
  const stream = Readable.from([Buffer.from('archivo de prueba')]);
  const result = estilizarContenido({
    document: { stream },
    fileName: 'prueba.mp4',
    mimetype: 'video/mp4',
    caption: 'Archivo de prueba'
  });
  assert.equal(result.document.stream, stream);
  assert.equal(result.fileName, 'prueba.mp4');
  assert.equal(result.mimetype, 'video/mp4');
  stream.destroy();
});
