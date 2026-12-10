import axios from 'axios';

/**
 * Subida de archivos clínicos (hemogramas, historias clínicas, documentos del paciente).
 * El backend los guarda en Cloudinary de forma privada y devuelve una URL propia que los entrega.
 * Si el backend no está disponible, quien llama conserva el archivo en base64 como antes.
 */
const isLocalhost = typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL)
  ? `${import.meta.env.VITE_API_URL}/api/files`
  : (isLocalhost ? 'http://localhost:5000/api/files' : null);

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const readFileAsDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error || new Error('No se pudo leer el archivo.'));
  reader.readAsDataURL(file);
});

export const fileApi = {
  isAvailable: () => Boolean(API_BASE_URL),

  /**
   * @param {{ dataUrl: string, fileName: string, category?: string, ownerId?: string }} input
   * @returns {Promise<{ url: string, publicId: string, fileName: string, mimeType: string, bytes: number, pages?: number }>}
   */
  async upload({ dataUrl, fileName, category = 'documento', ownerId = '' }) {
    if (!API_BASE_URL) throw new Error('El almacenamiento de archivos no está disponible.');
    try {
      const res = await axios.post(API_BASE_URL, { dataUrl, fileName, category, ownerId }, { timeout: 120000 });
      const data = res.data?.data;
      if (!data?.url) throw new Error('Respuesta inválida del servidor de archivos.');
      return data;
    } catch (err) {
      throw new Error(err.response?.data?.message || err.message || 'No se pudo subir el archivo.');
    }
  },
};

/** Referencia mínima que se guarda en el registro (sin base64). */
export const toStoredFileRef = (uploaded) => (uploaded ? {
  url: uploaded.url,
  publicId: uploaded.publicId,
  fileName: uploaded.fileName,
  mimeType: uploaded.mimeType,
  bytes: uploaded.bytes,
  pages: uploaded.pages || null,
  uploadedAt: uploaded.uploadedAt,
} : null);

export default fileApi;
