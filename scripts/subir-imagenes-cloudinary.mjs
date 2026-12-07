// Sube a Cloudinary (cloud oiaig120, preset firmado ml_default) las imágenes locales del portal.
// Uso (desde la raíz del proyecto):  node scripts/subir-imagenes-cloudinary.mjs
// Requiere en el .env de la raíz (o variables de entorno):  CLOUDINARY_API_KEY=...  CLOUDINARY_API_SECRET=...
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { basename, extname, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CLOUD = process.env.CLOUDINARY_CLOUD_NAME || 'oiaig120';
const PRESET = process.env.CLOUDINARY_UPLOAD_PRESET || 'ml_default';

// Lectura mínima de backend/.env sin dependencias
// (.env de la raíz; si todavía usas el antiguo backend/.env también lo lee)
for (const envPath of [resolve(raiz, '.env'), resolve(raiz, '.env')]) {
  if (!existsSync(envPath)) continue;
  for (const linea of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = linea.match(/^\s*(CLOUDINARY_[A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
const API_KEY = process.env.CLOUDINARY_API_KEY;
const API_SECRET = process.env.CLOUDINARY_API_SECRET;
if (!API_KEY || !API_SECRET) {
  console.error('Faltan CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET (agrégalos al .env de la raíz; no se suben a GitHub).');
  process.exit(1);
}

const archivos = [
  'frontend/public/osd-servicio-personalizado.png',
  'frontend/public/osd-gracias-confianza.png',
  'frontend/public/body-condition-score.png',
];

for (const rel of archivos) {
  const ruta = resolve(raiz, rel);
  if (!existsSync(ruta)) { console.warn(`⚠ No existe ${rel}, se omite.`); continue; }
  const publicId = basename(ruta, extname(ruta)); // use_filename, sin extensión
  const timestamp = Math.floor(Date.now() / 1000);
  // Parámetros firmados, en orden alfabético
  const firmados = { overwrite: 'true', public_id: publicId, timestamp, unique_filename: 'false', upload_preset: PRESET, use_filename: 'true' };
  const aFirmar = Object.keys(firmados).sort().map((k) => `${k}=${firmados[k]}`).join('&');
  const signature = createHash('sha1').update(aFirmar + API_SECRET).digest('hex');

  const form = new FormData();
  form.append('file', new Blob([readFileSync(ruta)]), basename(ruta));
  for (const [k, v] of Object.entries(firmados)) form.append(k, String(v));
  form.append('api_key', API_KEY);
  form.append('signature', signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, { method: 'POST', body: form });
  const data = await res.json();
  if (!res.ok) { console.error(`✗ ${rel}: ${data?.error?.message || res.status}`); process.exitCode = 1; continue; }
  console.log(`✓ ${rel} -> ${data.secure_url}  (public_id: ${data.public_id})`);
  if (data.public_id !== publicId) {
    console.warn(`  ⚠ El preset añadió carpeta/prefijo: ajusta frontend/src/shared/cloudinary.js para usar "${data.public_id}".`);
  }
}
