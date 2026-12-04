const escapar = (t) => String(t).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

const objeto = (num, cuerpo) => `${num} 0 obj\n${cuerpo}\nendobj\n`;

export const crearPdfDecoracion = (titulo, lineas = []) => {
  const contenido = [
    `BT /F1 36 Tf 72 770 Td (${escapar(titulo)}) Tj ET`,
    `BT /F2 16 Tf 72 726 Td (${escapar(lineas[0] ?? '')}) Tj ET`,
    ...lineas.slice(1).map((linea, i) => `BT /F2 12 Tf 72 ${690 - i * 22} Td (${escapar(linea)}) Tj ET`)
  ].join('\n');

  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(contenido, 'latin1')} >>\nstream\n${contenido}\nendstream`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objetos.forEach((cuerpo, i) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += objeto(i + 1, cuerpo);
  });

  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

  return Buffer.from(pdf, 'latin1');
};
