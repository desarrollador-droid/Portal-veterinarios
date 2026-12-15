import { effectivePermissions } from './permissions.js';

/**
 * Quita datos sensibles antes de responder: contraseñas, PIN, la etiqueta [PWD:...] que Kea guarda
 * en OBSERVACIONES y el código del QR de pre-registro. Indica si la cuenta tiene contraseña.
 */
const stripPwdTag = (s) => String(s || '').replace(/\[PWD:[^\]]*\]\s*/gi, '').trim();

export const sanitizeVet = (v) => {
  if (!v) return v;
  const { contrasena, password, pin, ...rest } = v;
  return {
    ...rest,
    // Permisos con los nombres actuales: los guardados, o los de su rol si nunca se asignaron
    permisos: v.accesoPendiente === true ? {} : effectivePermissions(v),
    ...(rest.observaciones !== undefined ? { observaciones: stripPwdTag(rest.observaciones) } : {}),
    tieneContrasena: Boolean(String(contrasena || password || pin || '').trim()),
  };
};

export const sanitizeClinic = (c, { keepIntakeCode = false } = {}) => {
  if (!c) return c;
  const { contrasena, password, pin, intakeCode, ...rest } = c;
  return {
    ...rest,
    ...(keepIntakeCode && intakeCode ? { intakeCode } : {}),
    ...(rest.observaciones !== undefined ? { observaciones: stripPwdTag(rest.observaciones) } : {}),
    tieneContrasena: Boolean(String(contrasena || password || pin || '').trim()),
    veterinariosAsociados: (c.veterinariosAsociados || []).map(sanitizeVet),
  };
};
