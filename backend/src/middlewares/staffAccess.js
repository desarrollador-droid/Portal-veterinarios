/**
 * Qué rutas del panel puede usar el personal interno y con qué permiso.
 * Lo que no está en la lista queda solo para el administrador principal (por defecto se niega).
 * Rutas relativas a /api/admin. La primera regla que coincide con método y ruta es la que vale.
 */
const RULES = [
  { method: 'GET', path: /^\/me$/ },
  { method: 'PUT', path: /^\/me\/password$/, propia: true },
  { method: 'GET', path: /^\/catalog$/ },
  { method: 'GET', path: /^\/(overview|analytics)$/, modules: ['resumen'] },
  // La lista de veterinarias también la usan los filtros de otros módulos (no trae contraseñas)
  { method: 'GET', path: /^\/clinics$/, modules: ['veterinarias', 'veterinarios', 'pacientes', 'solicitudes', 'resultados'] },
  { method: 'GET', path: /^\/clinics\/sync$/, modules: ['veterinarias'] },
  { method: 'POST', path: /^\/clinics\/sync$/, modules: ['veterinarias'], level: 'editar' },
  { method: 'GET', path: /^\/clinics\/[^/]+$/, modules: ['veterinarias'] },
  { method: 'PUT', path: /^\/clinics\/[^/]+$/, modules: ['veterinarias'], level: 'editar' },
  { method: 'PATCH', path: /^\/clinics\/[^/]+\/status$/, modules: ['veterinarias'], level: 'editar' },
  { method: 'GET', path: /^\/veterinarians$/, modules: ['veterinarios'] },
  { method: 'PATCH', path: /^\/veterinarians$/, modules: ['veterinarios'], level: 'editar' },
  { method: 'GET', path: /^\/patients$/, modules: ['pacientes'] },
  { method: 'GET', path: /^\/solicitudes$/, modules: ['solicitudes'] },
  { method: 'PATCH', path: /^\/solicitudes\/[^/]+\/estado$/, modules: ['solicitudes'], level: 'editar' },
  { method: 'GET', path: /^\/qpcr-profiles$/, modules: ['perfiles'] },
  { method: 'GET', path: /^\/resultados$/, modules: ['resultados'] },
];

// El personal nunca cambia contraseñas ni PIN de clientes
const CAMPOS_CLAVE = ['nuevaContrasena', 'contrasena', 'password', 'pin'];

const prohibido = (res, message) => res.status(403).json({ success: false, code: 'PROHIBIDO', message });

/** Aplica los permisos del personal interno; al administrador principal lo deja pasar */
export const requireStaffAccess = (req, res, next) => {
  if (!req.staff) return next();
  const method = req.method === 'HEAD' ? 'GET' : req.method;
  const ruta = req.path.replace(/\/+$/, '') || '/';
  const regla = RULES.find((r) => r.method === method && r.path.test(ruta));
  if (!regla) return prohibido(res, 'Esta sección es solo para el administrador principal.');

  if (regla.propia) return next(); // su propia contraseña
  if (regla.modules) {
    const modulos = req.staff.permisos || {};
    const necesita = regla.level || 'ver';
    const ok = regla.modules.some((m) => modulos[m] && (necesita === 'ver' || modulos[m] === 'editar'));
    if (!ok) {
      return prohibido(res, necesita === 'editar'
        ? 'Tu rol solo puede consultar esta sección, no modificarla.'
        : 'Tu rol no tiene acceso a esta sección.');
    }
  }
  if (req.body && typeof req.body === 'object' && CAMPOS_CLAVE.some((k) => req.body[k])) {
    return prohibido(res, 'Solo el administrador principal puede cambiar contraseñas.');
  }
  return next();
};
