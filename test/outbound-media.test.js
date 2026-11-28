import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getStream } from 'baileys';
import { prepareOutboundMedia } from '../lib/media/outbound-media.js';

async function withServer(handler, callback) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    await callback(`http://127.0.0.1:${port}/media`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

async function sourceFiles(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist' || entry.name === 'build' || entry.name === 'vendor') continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await sourceFiles(fullPath));
    else if (/\.(?:js|mjs|cjs|ts|tsx)$/.test(entry.name)) files.push(fullPath);
  }
  return files;
}

test('descarga una URL remota a Buffer antes de enviarla', async () => {
  const expected = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  await withServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': expected.length });
    res.end(expected);
  }, async (url) => {
    const media = await prepareOutboundMedia(url);
    assert.ok(Buffer.isBuffer(media));
    assert.deepEqual(media, expected);
  });
});

test('convierte una ruta local a stream que Baileys puede consumir', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'zenbot-outbound-test-'));
  const filePath = path.join(dir, 'local.jpg');
  const expected = Buffer.from('bytes del archivo local');
  await fs.writeFile(filePath, expected);
  let stream;
  try {
    const media = await prepareOutboundMedia(filePath);
    assert.equal('url' in media, false);
    stream = media.stream;
    const baileysMedia = await getStream(media);
    assert.equal(baileysMedia.type, 'readable');
    const chunks = [];
    for await (const chunk of baileysMedia.stream) chunks.push(chunk);
    assert.deepEqual(Buffer.concat(chunks), expected);
  } finally {
    stream?.destroy();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('rechaza una respuesta HTML en lugar de guardar una página como imagen', async () => {
  await withServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end('<html>not media</html>');
  }, async (url) => {
    await assert.rejects(prepareOutboundMedia(url), /no un archivo multimedia/);
  });
});

test('ningún archivo fuente arma payloads multimedia con url directa', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const files = await sourceFiles(root);
  const kinds = ['image', 'video', 'ptv', 'audio', 'document', 'sticker'].join('|');
  const directField = new RegExp(`(?:${kinds})\\s*:\\s*\\{\\s*url\\s*:`);
  const computedField = /\[[^\]]+\]\s*:\s*\{\s*url\s*:/;
  const violations = [];
  for (const file of files) {
    const source = await fs.readFile(file, 'utf8');
    if (directField.test(source) || computedField.test(source)) violations.push(path.relative(root, file));
  }
  assert.deepEqual(violations, []);
  const socketSource = await fs.readFile(path.join(root, 'lib/baileys.js'), 'utf8');
  assert.match(socketSource, /const localImage = await prepareOutboundMedia\(image\)/);
  assert.match(socketSource, /prepareWAMessageMedia\(\{ image: localImage \}/);
});
