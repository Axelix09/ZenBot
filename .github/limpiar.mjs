import fs from 'node:fs';
import path from 'node:path';
import * as acorn from 'acorn';

const MARCA = '// Zyrix Bot © Axelix09';
const modo = process.argv[2] || 'zen';
const raiz = process.cwd();

const sinComentarios = (src) => {
  const comentarios = [];
  acorn.parse(src, {
    ecmaVersion: 'latest',
    sourceType: 'module',
    allowHashBang: true,
    allowAwaitOutsideFunction: true,
    allowReturnOutsideFunction: true,
    onComment: (_bloque, _texto, inicio, fin) => comentarios.push([inicio, fin])
  });
  let salida = '';
  let pos = 0;
  for (const [inicio, fin] of comentarios) {
    salida += src.slice(pos, inicio);
    const quitado = src.slice(inicio, fin);
    const saltos = (quitado.match(/\n/g) || []).length;
    if (saltos) salida += '\n'.repeat(saltos);
    pos = fin;
  }
  return salida + src.slice(pos);
};

const archivos = [];
const recorrer = (dir) => {
  for (const entrada of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entrada.name === '.git' || entrada.name === 'node_modules' || entrada.name === '.github') continue;
    const ruta = path.join(dir, entrada.name);
    if (entrada.isDirectory()) recorrer(ruta);
    else if (/\.(js|mjs|cjs)$/.test(entrada.name)) archivos.push(ruta);
  }
};
recorrer(raiz);

let cambiados = 0;
for (const archivo of archivos) {
  const src = fs.readFileSync(archivo, 'utf8');
  let salida = sinComentarios(src);
  if (modo === 'zyrix') {
    const tieneMarca = src.split('\n').some((linea) => linea.trim() === MARCA);
    const lineas = salida.split('\n').filter((linea) => linea.trim() !== MARCA);
    salida = lineas.join('\n').replace(/^\s*\n/, '');
    if (tieneMarca) salida = `${MARCA}\n${salida}`;
  }
  salida = salida.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
  if (salida !== src) {
    fs.writeFileSync(archivo, salida);
    cambiados++;
  }
}
console.log(`archivos revisados: ${archivos.length}, cambiados: ${cambiados}`);
