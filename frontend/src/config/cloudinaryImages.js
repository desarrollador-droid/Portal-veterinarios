/**
 * Imágenes estáticas del portal alojadas en Cloudinary (cuenta oiaig120, carpeta "vetlab/").
 * f_auto entrega WebP/AVIF según el navegador y q_auto ajusta la calidad automáticamente.
 * Para subir o reemplazar imágenes: backend/scripts/uploadImagesToCloudinary.js
 */
const CLOUDINARY_BASE = 'https://res.cloudinary.com/oiaig120/image/upload';

const cloudinaryUrl = (publicId, transform = 'f_auto,q_auto') => `${CLOUDINARY_BASE}/${transform}/${publicId}`;

export const IMAGES = {
  servicioPersonalizado: cloudinaryUrl('vetlab/osd-servicio-personalizado.png'),
  graciasConfianza: cloudinaryUrl('vetlab/osd-gracias-confianza.png'),
  bodyConditionScore: cloudinaryUrl('vetlab/body-condition-score.png'),
  osdLogo: cloudinaryUrl('vetlab/osd-logo.png'),
};
