/**
 * Sube imágenes a Cloudinary (carpeta "vetlab/").
 *
 * Uso (desde la carpeta backend):
 *   node scripts/uploadImagesToCloudinary.js <ruta-imagen> [<ruta-imagen> ...]
 * El public_id es "vetlab/<nombre-del-archivo-sin-extensión>"; si ya existe se sobrescribe,
 * así que para reemplazar una imagen basta con subir un archivo con el mismo nombre.
 * Imágenes actuales: vetlab/osd-servicio-personalizado, vetlab/osd-gracias-confianza,
 * vetlab/body-condition-score, vetlab/osd-logo (ver frontend/src/config/cloudinaryImages.js).
 * Requiere CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET en backend/.env.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, '../.env') });

const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: apiSecret } = process.env;
if (!cloud || !apiKey || !apiSecret) {
  console.error('Faltan CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY o CLOUDINARY_API_SECRET en backend/.env');
  process.exit(1);
}

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Indica al menos una imagen: node scripts/uploadImagesToCloudinary.js <ruta-imagen> [...]');
  process.exit(1);
}
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' };
const IMAGES = files.map((file) => ({
  file,
  publicId: `vetlab/${path.basename(file, path.extname(file)).toLowerCase().replace(/[^a-z0-9_-]+/g, '-')}`,
}));

function sign(params) {
  const toSign = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  return crypto.createHash('sha1').update(toSign + apiSecret).digest('hex');
}

async function upload({ file, publicId }) {
  const abs = path.resolve(file);
  if (!fs.existsSync(abs)) throw new Error(`${file}: no existe`);
  const params = { overwrite: 'true', public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const form = new FormData();
  const type = MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream';
  form.append('file', new Blob([fs.readFileSync(abs)], { type }), path.basename(abs));
  Object.entries(params).forEach(([k, v]) => form.append(k, String(v)));
  form.append('api_key', apiKey);
  form.append('signature', sign(params));

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: 'POST', body: form });
  const data = await res.json();
  if (!res.ok) throw new Error(`${file}: ${data?.error?.message || res.status}`);
  return data;
}

let failed = 0;
for (const img of IMAGES) {
  try {
    const r = await upload(img);
    console.log(`OK  ${img.file} -> ${r.secure_url} (${r.width}x${r.height}, ${Math.round(r.bytes / 1024)} KB)`);
  } catch (err) {
    failed += 1;
    console.error(`ERR ${err.message}`);
  }
}
process.exit(failed ? 1 : 0);
