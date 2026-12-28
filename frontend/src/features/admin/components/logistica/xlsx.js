// Generador mínimo de .xlsx (ZIP STORE + XML) sin dependencias externas. Tomado de la app de mensajeros.
const te = new TextEncoder();
const CRC_TAB = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TAB[n] = c >>> 0;
}
function crc32(u8) {
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) c = CRC_TAB[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function escXml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function colRef(idx) {
  let s = '', n = idx + 1;
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
function sheetXml(headers, rows) {
  const all = [headers, ...rows];
  const body = all.map((fila, rIdx) => {
    const cells = fila.map((v, cIdx) => {
      const ref = colRef(cIdx) + (rIdx + 1);
      if (typeof v === 'number' && Number.isFinite(v) && rIdx > 0) {
        return `<c r="${ref}"><v>${v}</v></c>`;
      }
      return `<c r="${ref}" t="inlineStr"><is><t>${escXml(v)}</t></is></c>`;
    }).join('');
    return `<row r="${rIdx + 1}">${cells}</row>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const ent of entries) {
    const nameU8 = te.encode(ent.name);
    const dataU8 = te.encode(ent.content);
    const crc = crc32(dataU8);

    const lh = new ArrayBuffer(30 + nameU8.length);
    const lv = new DataView(lh);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataU8.length, true);
    lv.setUint32(22, dataU8.length, true);
    lv.setUint16(26, nameU8.length, true);
    new Uint8Array(lh, 30).set(nameU8);

    const ch = new ArrayBuffer(46 + nameU8.length);
    const cv = new DataView(ch);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataU8.length, true);
    cv.setUint32(24, dataU8.length, true);
    cv.setUint16(28, nameU8.length, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(ch, 46).set(nameU8);

    locals.push(new Uint8Array(lh), dataU8);
    centrals.push(new Uint8Array(ch));
    offset += lh.byteLength + dataU8.byteLength;
  }

  const cdSize = centrals.reduce((a, b) => a + b.byteLength, 0);
  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + cdSize + 22;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const part of locals) { out.set(part, pos); pos += part.byteLength; }
  for (const part of centrals) { out.set(part, pos); pos += part.byteLength; }
  out.set(new Uint8Array(eocd), pos);
  return out;
}

function generarRutasXlsxBytes(tabla, resumen) {
  const hDet = ['Vehiculo', 'Orden_Parada', 'ID_Pedido', 'Cliente', 'Latitud', 'Longitud', 'Tiempo_Servicio_min', 'Prioridad'];
  const rDet = (tabla || []).map(x => [
    x.Vehiculo || '', Number(x.Orden_Parada) || 0, x.ID_Pedido || '', x.Cliente || '',
    Number(x.Latitud) || 0, Number(x.Longitud) || 0, Number(x.Tiempo_Servicio_min) || 0, Number(x.Prioridad) || 1,
  ]);
  const hRes = ['Vehiculo', 'Numero_Entregas', 'Distancia_Total_km', 'Tiempo_Estimado_min', 'Tiempo_Estimado_hrs'];
  const rRes = (resumen || []).map(x => [
    x.Vehiculo || '', Number(x.Numero_Entregas) || 0, Number(x.Distancia_Total_km) || 0,
    Number(x.Tiempo_Estimado_min) || 0, Number(x.Tiempo_Estimado_hrs) || 0,
  ]);

  return buildZip([
    {
      name: '[Content_Types].xml',
      content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '</Types>',
    },
    {
      name: '_rels/.rels',
      content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
    },
    {
      name: 'xl/workbook.xml',
      content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets>' +
        '<sheet name="Detalle de Rutas" sheetId="1" r:id="rId1"/>' +
        '<sheet name="Resumen por Vehiculo" sheetId="2" r:id="rId2"/>' +
        '</sheets></workbook>',
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>' +
        '</Relationships>',
    },
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml(hDet, rDet) },
    { name: 'xl/worksheets/sheet2.xml', content: sheetXml(hRes, rRes) },
  ]);
}

function exportarRutasXlsx(tabla, resumen, nombre = 'rutas_optimizadas.xlsx') {
  const bytes = generarRutasXlsxBytes(tabla, resumen);
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export { exportarRutasXlsx };
