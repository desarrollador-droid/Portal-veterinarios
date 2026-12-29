import axios from 'axios';
import { clinicApi, clearClinicCache } from '../../dashboard/services/clinicApi.js';
import { patientApi } from '../../dashboard/services/patientApi.js';
import { adminApi } from '../../admin/services/adminApi.js';

const AUTH_STORAGE_KEY = 'osd_auth_session';

const isLocalhost = typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const AUTH_API = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL)
  ? `${import.meta.env.VITE_API_URL}/api/auth`
  : (isLocalhost ? 'http://localhost:5000/api/auth' : null);

function cleanNumber(val) {
  if (!val) return '';
  return String(val).replace(/[^0-9]/g, '').trim();
}

export const authService = {
  /**
   * Obtiene la sesión del usuario / clínica actualmente autenticado
   */
  getCurrentUser() {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY) || sessionStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (_) {
      return null;
    }
  },

  /**
   * Guarda de forma persistente y redundante la sesión activa
   */
  saveSession(session) {
    if (!session) return;
    try {
      const serialized = JSON.stringify(session);
      localStorage.setItem(AUTH_STORAGE_KEY, serialized);
      sessionStorage.setItem(AUTH_STORAGE_KEY, serialized);
      if (session.clinicId) {
        localStorage.setItem('vetlab_active_clinic_id', session.clinicId);
        sessionStorage.setItem('vetlab_active_clinic_id', session.clinicId);
      }
    } catch (_) {}
  },

  /**
   * Inicio de sesión del administrador de la plataforma OSD (validado en el backend)
   */
  async loginAdmin({ email, password }) {
    if (!email || !password) {
      return { success: false, message: 'Ingresa el correo y la contraseña de administrador.' };
    }
    try {
      const data = await adminApi.login(email.trim(), password);
      if (data?.requires2fa) {
        return { success: true, requires2fa: true, challengeId: data.challengeId, channels: data.channels || [] };
      }
      return { success: true, session: this.startAdminSession(data) };
    } catch (err) {
      return { success: false, message: err.message || 'No fue posible iniciar sesión como administrador.' };
    }
  },

  /** Segundo paso del administrador: valida el código recibido por SMS */
  async verifyAdminCode({ challengeId, code }) {
    if (!/^\d{6}$/.test(String(code || '').trim())) {
      return { success: false, message: 'Ingresa el código de 6 dígitos que llegó a tu teléfono.' };
    }
    try {
      const data = await adminApi.verifyLoginCode(challengeId, String(code).trim());
      return { success: true, session: this.startAdminSession(data) };
    } catch (err) {
      return { success: false, message: err.message || 'No fue posible verificar el código.' };
    }
  },

  async resendAdminCode(challengeId) {
    try {
      await adminApi.resendLoginCode(challengeId);
      return { success: true };
    } catch (err) {
      return { success: false, message: err.message || 'No fue posible reenviar el código.' };
    }
  },

  /**
   * Asociado recién registrado por su cuenta que aún no tiene permisos asignados por su veterinaria.
   * Solo cuenta la marca explícita del registro nuevo ([PENDIENTE] en Kea): los médicos antiguos
   * nunca la tienen y entran directo al portal.
   */
  isVetPending(vet) {
    return vet?.accesoPendiente === true;
  },

  /**
   * Vuelve a consultar al veterinario asociado de la sesión (p. ej. desde la pantalla de bienvenida)
   * y actualiza la sesión si la veterinaria ya le asignó permisos.
   */
  async refreshVetAccess(session) {
    if (!session?.isVeterinarioAsociado || !session.clinicId || !AUTH_API) return { session, pending: false };
    try {
      // El servidor revisa el estado actual del médico y renueva el token
      const res = await axios.get(`${AUTH_API}/me`, { timeout: 15000 });
      const fresh = res.data?.data?.session;
      if (!fresh?.token) return { session, pending: true };
      const pending = fresh.vetAccesoPendiente === true;
      this.saveSession(fresh);
      return { session: fresh, pending };
    } catch (err) {
      // 401: la cuenta fue bloqueada o la sesión venció
      return { session, pending: true, blocked: err.response?.status === 401 };
    }
  },

  /**
   * Sesión de logística (supervisores y mensajeros). Entran por el login único con usuario + PIN
   * de la app de mensajeros; el servidor responde { logistica: { token, ... } }.
   */
  _startLogisticaSession(data) {
    const session = {
      role: 'logistica',
      token: data.token,
      tokenExpiresAt: data.expiresAt,
      usuario: data.usuario,
      nombre: data.nombre,
      roles: data.roles || [],
      loginAt: new Date().toISOString(),
    };
    this.saveSession(session);
    return session;
  },

  /** Personal interno: usa el panel de administración (mismo token de admin) limitado a sus módulos */
  _startStaffSession(data) {
    const session = {
      role: 'admin',
      staff: true,
      adminToken: data.token,
      adminTokenExpiresAt: data.expiresAt,
      usuario: data.usuario,
      nombre: data.nombre || data.usuario,
      cargo: data.cargo || '',
      modulos: data.modulos || {},
      loginAt: new Date().toISOString(),
    };
    this.saveSession(session);
    return session;
  },

  startAdminSession(data) {
    const session = {
      role: 'admin',
      adminToken: data.token,
      adminTokenExpiresAt: data.expiresAt,
      email: data.email,
      nombre: 'Administrador OSD',
      loginAt: new Date().toISOString(),
    };
    this.saveSession(session);
    return session;
  },

  /**
   * Sesión del portal veterinario que ya no sirve: creada antes de que el servidor validara
   * el inicio de sesión (sin token) o con el token vencido. El administrador no aplica.
   */
  isStalePortalSession(session) {
    if (!session || session.role === 'admin') return false;
    return !session.token || (session.tokenExpiresAt && session.tokenExpiresAt < Date.now());
  },

  /** Guarda la sesión que devuelve el servidor y deja en el navegador solo la veterinaria propia */
  _startPortalSession(data) {
    const session = data.session;
    clearClinicCache();
    if (data.clinic) clinicApi.cacheOwnClinic(data.clinic);
    this.saveSession(session);
    // Sincronizar pacientes en segundo plano para que la clínica tenga sus pacientes actualizados
    patientApi.syncKea().catch(() => {});
    return session;
  },

  /**
   * Inicia sesión con NIT, cédula, tarjeta profesional o correo. El servidor valida la contraseña.
   * Si la cuenta aún no tiene contraseña responde { success: true, needsPassword, hasEmail, maskedEmail }.
   */
  async login({ identifier, password = '' }) {
    if (!identifier || !identifier.trim()) {
      return {
        success: false,
        message: 'Por favor ingresa tu NIT, cédula, correo o usuario para continuar.',
      };
    }
    if (!AUTH_API) {
      return { success: false, message: 'No hay conexión con el servidor de VetLab. Intenta de nuevo en unos minutos.' };
    }

    try {
      const res = await axios.post(`${AUTH_API}/login`, { identifier: identifier.trim(), password }, { timeout: 30000 });
      const data = res.data?.data || {};
      // Supervisor o mensajero: entró con usuario + PIN por el mismo login
      if (data.logistica?.token) {
        return { success: true, session: this._startLogisticaSession(data.logistica) };
      }
      // Personal interno de OSD: panel de administración con los módulos de su rol
      if (data.staff?.token) {
        return { success: true, session: this._startStaffSession(data.staff) };
      }
      if (data.needsPassword) {
        return { success: true, needsPassword: true, hasEmail: Boolean(data.hasEmail), maskedEmail: data.maskedEmail || '' };
      }
      if (!data.session?.token) {
        return { success: false, message: 'Respuesta inválida del servidor. Intenta de nuevo.' };
      }
      const session = this._startPortalSession(data);
      return { success: true, session, clinic: data.clinic };
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message
          || (err.code === 'ERR_NETWORK' || err.code === 'ECONNABORTED'
            ? 'No hay conexión con el servidor de VetLab. Intenta de nuevo en unos minutos.'
            : 'Error inesperado al intentar iniciar sesión. Por favor intenta de nuevo.'),
      };
    }
  },

  /**
   * Cierra la sesión activa y limpia almacenamiento
   */
  logout() {
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
      localStorage.removeItem('vetlab_active_clinic_id');
      sessionStorage.removeItem('vetlab_active_clinic_id');
    } catch (_) {}
    clearClinicCache();
  },

  /**
   * Registra un nuevo cliente a partir del formulario oficial de creación OSD
   */
  async registerClient(clientFormData) {
    try {
      const isIndependiente = Boolean(
        clientFormData.tipoCliente === 'independiente' ||
        clientFormData.nombreEmpresa?.toLowerCase().startsWith('dr') ||
        clientFormData.nombreEmpresa?.toLowerCase().startsWith('médic')
      );

      const cleanNit = cleanNumber(clientFormData.nit);
      const contrasena = (clientFormData.contrasena || clientFormData.password || clientFormData.pin || '').trim();

      const clinicPayload = {
        type: isIndependiente ? 'independiente' : 'veterinaria',
        nit: cleanNit,
        cedula: cleanNit,
        contrasena: contrasena,
        password: contrasena,
        nombreVeterinaria: clientFormData.nombreEmpresa?.trim() || '',
        nombreMedico: clientFormData.nombreEmpresa?.trim() || '',
        directorMedico: {
          nombre: (clientFormData.nombreDirectorMedico || '').trim(),
          telefono: (clientFormData.telefonoDirectorMedico || '').trim(),
        },
        administrativa: {
          nombreResponsable: (clientFormData.nombreResponsablePagos || '').trim(),
          telefonoPagos: (clientFormData.telefonoPagos || '').trim(),
        },
        recoleccion: {
          ciudad: (clientFormData.ciudad || '').trim(),
          direccionFisica: (clientFormData.direccionFisica || '').trim(),
          departamento: 'Colombia',
          indicacionesRuta: 'Donde el repartidor recogerá las muestras',
        },
        correos: {
          facturacion: (clientFormData.correoFacturacion || '').trim().toLowerCase(),
          resultados: (clientFormData.correoFacturacion || '').trim().toLowerCase(),
        },
        documentos: {
          rutNumero: cleanNit,
          rutArchivo: clientFormData.rutFileName || 'RUT_Adjunto.pdf',
        },
        // Respuestas de la encuesta y caracterización OSD
        capacitacionOSD: clientFormData.capacitacionOSD || 'No',
        capacitacionQpcr: clientFormData.capacitacionQpcr || '',
        capacitacionQpcrOtro: clientFormData.capacitacionQpcrOtro || '',
        cantidadVeterinarios: clientFormData.cantidadVeterinarios || '',
        cuentaConEspecialistas: clientFormData.cuentaConEspecialistas || 'No',
        especialistas: Array.isArray(clientFormData.especialistas) ? clientFormData.especialistas : [],
        frecuenciaPcrMensual: clientFormData.frecuenciaPcrMensual || '',
        medioConocisteOSD: clientFormData.medioConocisteOSD || '',
        observaciones: clientFormData.observaciones || '',
        esClinicaActiva: true,
      };

      // El servidor crea la cuenta y devuelve la sesión ya iniciada
      const { clinic: createdClinic, session: serverSession } = await clinicApi.registerClinic(clinicPayload);
      const session = this._startPortalSession({ session: serverSession, clinic: createdClinic });

      return {
        success: true,
        session,
        clinic: createdClinic,
      };
    } catch (err) {
      console.error('Error en authService.registerClient:', err);
      return {
        success: false,
        message: err.message || 'Error al registrar el nuevo cliente en la base de datos.',
      };
    }
  },
};
