// Imágenes del portal alojadas en Cloudinary (cloud: oiaig120).
// El public_id es el nombre del archivo sin extensión (preset ml_default: use filename, sin nombre único, overwrite).
const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || 'oiaig120';

export const cloudinaryUrl = (publicId, transformations = 'f_auto,q_auto') =>
  `https://res.cloudinary.com/oiaig120/image/upload/${transformations}/${publicId}`;

export const IMAGENES = {
  servicioPersonalizado: cloudinaryUrl('osd-servicio-personalizado'),
  graciasConfianza: cloudinaryUrl('osd-gracias-confianza'),
  bodyConditionScore: cloudinaryUrl('body-condition-score'),
};
