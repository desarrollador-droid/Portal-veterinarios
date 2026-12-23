import crypto from 'crypto';

/**
 * Almacenamiento de archivos clínicos (hemogramas, historias clínicas, documentos del paciente) en Cloudinary.
 *
 * - Los archivos se suben como "authenticated": la URL pública de Cloudinary NO los entrega.
 * - El portal los consulta a través del backend (GET /api/files/:token). El token identifica el archivo
 *   y va firmado con HMAC, así que solo funcionan las referencias emitidas por este servidor.
 * - El backend descarga el archivo de Cloudinary con un enlace privado que vence en 60 segundos.
 */

const MAX_BYTES = 10 * 1024 * 1024; // límite de archivo del plan de Cloudinary

const ALLOWED = {
  'application/pdf': { ext: 'pdf', resourceType: 'image' },
  'image/png': { ext: 'png', resourceType: 'image' },
  'image/jpeg': { ext: 'jpg', resourceType: 'image' },
  'image/jpg': { ext: 'jpg', resourceType: 'image' },
  'image/webp': { ext: 'webp', resourceType: 'image' },
  'image/gif': { ext: 'gif', resourceType: 'image' },
  'application/msword': { ext: 'doc', resourceType: 'raw' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { ext: 'docx', resourceType: 'raw' },
};
// Audios del dictado por voz: solo se aceptan cuando el que sube es el asistente de voz (allowAudio).
// En Cloudinary el audio se guarda como recurso "video".
const ALLOWED_AUDIO = {
  'audio/webm': { ext: 'webm', resourceType: 'video' },
  'audio/ogg': { ext: 'ogg', resourceType: 'video' },
  'audio/mp4': { ext: 'm4a', resourceType: 'video' },
};
const EXT_TO_MIME = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4', mp4: 'audio/mp4',
};

const cfg = () => ({
  cloud: process.env.CLOUDINARY_CLOUD_NAME,
  key: process.env.CLOUDINARY_API_KEY,
  secret: process.env.CLOUDINARY_API_SECRET,
  signingSecret: process.env.FILES_SIGNING_SECRET || process.env.CLOUDINARY_API_SECRET,
});

const httpError = (status, message) => Object.assign(new Error(message), { status });

function cloudinarySign(params, secret) {
  const toSign = Object.keys(params).sort()
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
    .map((k) => `${k}=${params[k]}`).join('&');
  return crypto.createHash('sha1').update(toSign + secret).digest('hex');
}

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

function hmac(data) {
  return b64url(crypto.createHmac('sha256', cfg().signingSecret).update(data).digest()).slice(0, 32);
}

/** Token opaco y firmado que identifica un archivo en Cloudinary. */
export function makeFileToken(ref) {
  const payload = b64url(JSON.stringify({ p: ref.publicId, r: ref.resourceType, f: ref.format || '', n: ref.fileName || '' }));
  return `${payload}.${hmac(payload)}`;
}

export function parseFileToken(token) {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return null;
  const expected = hmac(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(fromB64url(payload).toString('utf8'));
    if (!data.p || !data.r) return null;
    return { publicId: data.p, resourceType: data.r, format: data.f || '', fileName: data.n || '' };
  } catch (_) {
    return null;
  }
}

function sanitizeSegment(text, fallback) {
  const clean = String(text || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return clean || fallback;
}

function parseDataUrl(dataUrl) {
  const match = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(String(dataUrl || ''));
  if (!match || !match[2]) throw httpError(400, 'El archivo debe enviarse codificado en base64.');
  return { mime: (match[1] || '').toLowerCase(), buffer: Buffer.from(match[3], 'base64') };
}

function detectMime(buffer, declared, fileName) {
  // Firma real del archivo (no confiar solo en lo que declara el navegador)
  const head = buffer.subarray(0, 8);
  if (head.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  if (head[0] === 0x89 && head.subarray(1, 4).toString() === 'PNG') return 'image/png';
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  if (head.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (head.subarray(0, 3).toString() === 'GIF') return 'image/gif';
  const ext = String(fileName || '').split('.').pop().toLowerCase();
  // .docx es un ZIP (PK..) y .doc un OLE (D0 CF 11 E0)
  if (head[0] === 0x50 && head[1] === 0x4b && ext === 'docx') return EXT_TO_MIME.docx;
  if (head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0 && ext === 'doc') return EXT_TO_MIME.doc;
  return null;
}

function detectAudioMime(buffer) {
  const head = buffer.subarray(0, 12);
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'audio/webm'; // EBML (WebM)
  if (head.subarray(0, 4).toString() === 'OggS') return 'audio/ogg';
  if (head.subarray(4, 8).toString() === 'ftyp') return 'audio/mp4'; // MP4 / M4A (Safari)
  return null;
}

export const fileStorageService = {
  isConfigured() {
    const { cloud, key, secret } = cfg();
    return Boolean(cloud && key && secret);
  },

  /**
   * Sube un archivo clínico.
   * @param {{ dataUrl: string, fileName: string, category?: string, ownerId?: string }} input
   * @returns ref { publicId, resourceType, format, fileName, mimeType, bytes, pages, uploadedAt, token }
   */
  async upload({ dataUrl, fileName, category = 'documento', ownerId = '', allowAudio = false }) {
    if (!this.isConfigured()) throw httpError(503, 'El almacenamiento de archivos no está configurado.');
    const { mime: declared, buffer } = parseDataUrl(dataUrl);
    if (buffer.length === 0) throw httpError(400, 'El archivo está vacío.');
    if (buffer.length > MAX_BYTES) throw httpError(413, 'El archivo supera el máximo permitido de 10 MB.');

    // allowAudio (dictado por voz) acepta solo audio; el resto de subidas, solo documentos e imágenes
    const mime = allowAudio ? detectAudioMime(buffer) : detectMime(buffer, declared, fileName);
    const kind = mime && (allowAudio ? ALLOWED_AUDIO[mime] : ALLOWED[mime]);
    if (!kind) {
      throw httpError(415, allowAudio
        ? 'Formato de audio no permitido (se acepta WebM, OGG o M4A).'
        : 'Formato no permitido. Sube un PDF, una imagen (JPG, PNG, WEBP) o un documento de Word.');
    }

    const { cloud, key, secret } = cfg();
    const baseName = sanitizeSegment(String(fileName || '').replace(/\.[^.]+$/, ''), 'archivo');
    const unique = `${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}`;
    const folder = `vetlab/archivos/${sanitizeSegment(ownerId, 'sin-paciente')}/${sanitizeSegment(category, 'documento')}`;
    // Los recursos "raw" conservan la extensión dentro del public_id
    const publicId = `${folder}/${unique}-${baseName}${kind.resourceType === 'raw' ? `.${kind.ext}` : ''}`;

    const params = { public_id: publicId, timestamp: Math.floor(Date.now() / 1000), type: 'authenticated' };
    const form = new FormData();
    form.append('file', `data:${mime};base64,${buffer.toString('base64')}`);
    Object.entries(params).forEach(([k, v]) => form.append(k, String(v)));
    form.append('api_key', key);
    form.append('signature', cloudinarySign(params, secret));

    let data;
    try {
      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${kind.resourceType}/upload`, { method: 'POST', body: form });
      data = await res.json();
      if (!res.ok) throw httpError(502, data?.error?.message || `Cloudinary respondió ${res.status}`);
    } catch (err) {
      if (err.status) throw err;
      throw httpError(502, `No se pudo subir el archivo: ${err.message}`);
    }

    const ref = {
      publicId: data.public_id,
      resourceType: data.resource_type,
      format: data.format || kind.ext,
      fileName: String(fileName || `${baseName}.${kind.ext}`).slice(0, 180),
      mimeType: mime,
      bytes: data.bytes,
      pages: data.pages || null,
      uploadedAt: new Date().toISOString(),
    };
    return { ...ref, token: makeFileToken(ref) };
  },

  /** Descarga el archivo desde Cloudinary con un enlace privado de corta duración. */
  async fetchFile(ref) {
    if (!this.isConfigured()) throw httpError(503, 'El almacenamiento de archivos no está configurado.');
    const { cloud, key, secret } = cfg();
    const now = Math.floor(Date.now() / 1000);
    const params = {
      public_id: ref.publicId,
      type: 'authenticated',
      timestamp: now,
      expires_at: now + 60,
      ...(ref.resourceType === 'raw' ? {} : { format: ref.format }),
    };
    const query = new URLSearchParams({
      ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
      api_key: key,
      signature: cloudinarySign(params, secret),
    });
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${ref.resourceType}/download?${query}`);
    if (res.status === 404) throw httpError(404, 'El archivo no existe o fue eliminado.');
    if (!res.ok) throw httpError(502, `Cloudinary respondió ${res.status} al descargar el archivo.`);
    const buffer = Buffer.from(await res.arrayBuffer());
    const ext = String(ref.format || ref.publicId.split('.').pop() || '').toLowerCase();
    return { buffer, mimeType: EXT_TO_MIME[ext] || res.headers.get('content-type') || 'application/octet-stream' };
  },
};

export default fileStorageService;
