import { clinicApi } from '../../dashboard/services/clinicApi.js';
import { patientApi } from '../../dashboard/services/patientApi.js';
import { adminApi } from '../../admin/services/adminApi.js';

const AUTH_STORAGE_KEY = 'osd_auth_session';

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
    if (!session?.isVeterinarioAsociado || !session.clinicId) return { session, pending: false };
    const res = await clinicApi.syncVeterinarians(session.clinicId).catch(() => null);
    const vet = (res?.clinic?.veterinariosAsociados || []).find((v) =>
      v.id === session.vetId || (session.vetCedula && String(v.cedula) === String(session.vetCedula)));
    if (!vet) return { session, pending: true };
    if (vet.estado === 'inactivo' || vet.estado === 'bloqueado' || vet.bloqueadoPorAdmin) {
      return { session, pending: true, blocked: true };
    }
    const pending = this.isVetPending(vet);
    const updated = {
      ...session,
      vetAccesoPendiente: pending,
      vetPermisos: pending ? {} : (vet.permisos || {}),
      vetRol: vet.rol || session.vetRol,
      vetRolNombre: vet.rolNombre || session.vetRolNombre,
    };
    this.saveSession(updated);
    return { session: updated, pending };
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
   * Inicia sesión con NIT, Cédula o Correo Electrónico
   */
  async login({ identifier, password = '' }) {
    if (!identifier || !identifier.trim()) {
      return {
        success: false,
        message: 'Por favor ingresa tu NIT, Cédula o correo electrónico para continuar.',
      };
    }

    const q = identifier.trim().toLowerCase();
    const qClean = cleanNumber(identifier);
    const qWithoutHyphen = identifier.includes('-') ? identifier.split('-')[0].trim() : '';
    const qCleanWithoutHyphen = cleanNumber(qWithoutHyphen);

    // Helpers de normalización y búsqueda
    const cleanPrefix = (str) => (str || '').toLowerCase().replace(/^zz[_\s]*/i, '').trim();

    const matchNitOrCedula = (val) => {
      const c = cleanNumber(val);
      if (!c) return false;
      if (qClean && (c === qClean || (qClean.length === c.length + 1 && qClean.startsWith(c)))) return true;
      if (qCleanWithoutHyphen && c === qCleanWithoutHyphen) return true;
      return false;
    };

    const matchEmail = (email) => {
      if (!email || !q) return false;
      const em = (email || '').toLowerCase().trim();
      return em === q || (q.includes('@') && em.includes(q));
    };

    const matchName = (name) => {
      if (!name || !q || q.length < 3) return false;
      const n = (name || '').toLowerCase().trim();
      const nClean = cleanPrefix(name);
      const qCleanName = cleanPrefix(q);
      if (n === q || nClean === qCleanName) return true;
      if (n.includes(q) || nClean.includes(qCleanName) || (qCleanName.length >= 4 && nClean.includes(qCleanName))) return true;
      return false;
    };

    try {
      let clinics = await clinicApi.getClinics();

      // Función auxiliar para buscar veterinario asociado en las clínicas
      const searchVet = (clinicsList) => {
        for (const clinic of clinicsList) {
          if (Array.isArray(clinic.veterinariosAsociados)) {
            const vet = clinic.veterinariosAsociados.find((v) => {
              const vEmail = (v.email || '').toLowerCase().trim();
              const vCed = cleanNumber(v.cedula);
              const vTp = (v.tarjetaProfesional || '').toLowerCase().trim();
              const vNom = (v.nombre || '').toLowerCase().trim();

              if (q && vEmail && (vEmail === q || matchEmail(vEmail))) return true;
              if (matchNitOrCedula(vCed)) return true;
              if (q && vTp && (vTp === q || vTp.replace(/[^a-z0-9]/g, '') === q.replace(/[^a-z0-9]/g, ''))) return true;
              if (q && q.length >= 4 && vNom && (vNom === q || vNom.includes(q) || q.includes(vNom))) return true;
              return false;
            });
            if (vet) return { vet, clinic };
          }
        }
        return null;
      };

      // Si el identificador es exactamente el NIT de una clínica, priorizar la clínica
      const isExactClinicNit = Boolean(qClean && clinics.some((c) => matchNitOrCedula(c.nit)));

      let vetMatch = !isExactClinicNit ? searchVet(clinics) : null;

      // Buscar si es una clínica
      const findClinicInList = (list) => {
        // 1. Coincidencia exacta por NIT o Cédula
        let match = list.find((c) => matchNitOrCedula(c.nit) || matchNitOrCedula(c.cedula));
        if (match) return match;

        // 2. Coincidencia por correo
        match = list.find((c) => matchEmail(c.correos?.facturacion) || matchEmail(c.correos?.resultados) || matchEmail(c.email));
        if (match) return match;

        // 3. Coincidencia por nombre (ignorando prefijo ZZ_ si existe)
        match = list.find((c) => matchName(c.nombreVeterinaria) || matchName(c.nombreMedico) || matchName(c.directorMedico?.nombre));
        if (match) return match;

        // 4. Búsqueda por substring de NIT
        if (qClean && qClean.length >= 5) {
          match = list.find((c) => cleanNumber(c.nit).includes(qClean) || cleanNumber(c.cedula).includes(qClean));
          if (match) return match;
        }

        return null;
      };

      let found = !vetMatch ? findClinicInList(clinics) : null;

      if (!found && isExactClinicNit) {
        vetMatch = searchVet(clinics);
      }

      // Si no se encuentra localmente o no tiene contraseña, sincronizar con Kea Tools
      if (!found && !vetMatch) {
        try {
          const syncRes = await clinicApi.syncKea();
          if (syncRes?.clinics && Array.isArray(syncRes.clinics)) {
            clinics = syncRes.clinics;
            if (!vetMatch) vetMatch = searchVet(clinics);
            if (!found && !vetMatch) {
              found = findClinicInList(clinics);
            }
          }
        } catch (_) {}
      }

      // Restricciones definidas por el administrador de la plataforma
      const clinicAccessError = (clinic) => {
        if (!clinic) return null;
        const nombreCliente = clinic.nombreVeterinaria || clinic.nombreMedico || 'tu clínica';
        if ((clinic.adminControl?.estado || clinic.estado) === 'inactivo') {
          const motivo = clinic.adminControl?.motivo ? ` Motivo: ${clinic.adminControl.motivo}.` : '';
          return `La cuenta de ${nombreCliente} se encuentra inactiva.${motivo} Comunícate con On Site Diagnostic para reactivarla.`;
        }
        if (clinic.adminControl?.accesoPortal === false) {
          return `El acceso al portal para ${nombreCliente} está deshabilitado. Comunícate con On Site Diagnostic.`;
        }
        return null;
      };

      // 1. AUTENTICACIÓN COMO MÉDICO VETERINARIO ASOCIADO
      if (vetMatch) {
        const { vet: foundVet, clinic: parentClinic } = vetMatch;

        const parentError = clinicAccessError(parentClinic);
        if (parentError) {
          return { success: false, message: parentError };
        }

        // Asociado recién registrado: entra, pero solo ve la bienvenida hasta que la veterinaria le asigne permisos
        const accesoPendiente = this.isVetPending(foundVet);

        if (foundVet.estado === 'inactivo' || foundVet.estado === 'bloqueado' || foundVet.bloqueadoPorAdmin) {
          const reason = foundVet.motivoBloqueo ? ` Motivo: ${foundVet.motivoBloqueo}.` : '';
          return {
            success: false,
            message: `Tu cuenta de profesional médico (${foundVet.nombre}) se encuentra ${foundVet.estado === 'bloqueado' ? 'bloqueada' : 'inactiva'}.${reason} Por favor contacta al administrador de ${parentClinic.nombreVeterinaria || 'tu clínica'}.`,
          };
        }

        // Validación de contraseña o PIN del veterinario
        const savedVetPass = String(foundVet.contrasena || foundVet.password || foundVet.pin || '').trim();
        const inputPass = String(password || '').trim();

        if (savedVetPass) {
          if (!inputPass) {
            return {
              success: false,
              message: 'Por favor ingresa tu contraseña o PIN de acceso para ingresar al portal.',
            };
          }
          if (inputPass !== savedVetPass) {
            return {
              success: false,
              message: 'La contraseña o PIN de acceso es incorrecto. Por favor verifica e intenta nuevamente.',
            };
          }
        }

        // Activar la clínica a la que pertenece
        await clinicApi.setActiveClinic(parentClinic.id);

        const session = {
          clinicId: parentClinic.id,
          nombre: parentClinic.type === 'independiente' ? parentClinic.nombreMedico : parentClinic.nombreVeterinaria,
          nit: parentClinic.nit || parentClinic.cedula,
          type: parentClinic.type,
          isVeterinarioAsociado: true,
          vetId: foundVet.id,
          vetNombre: foundVet.nombre,
          vetCedula: foundVet.cedula,
          vetTarjetaProfesional: foundVet.tarjetaProfesional,
          vetRol: foundVet.rol || 'veterinario_planta',
          vetRolNombre: foundVet.rolNombre || 'Veterinario de Planta',
          vetPermisos: accesoPendiente ? {} : (foundVet.permisos || {}),
          vetAccesoPendiente: accesoPendiente,
          vetEmail: foundVet.email,
          vetTelefono: foundVet.telefono,
          vetSedeId: foundVet.sedeId,
          vetSedeNombre: foundVet.sedeNombre,
          email: foundVet.email || parentClinic.correos?.facturacion || '',
          director: parentClinic.directorMedico?.nombre || parentClinic.nombreMedico || 'Responsable Médico',
          telefono: foundVet.telefono || parentClinic.directorMedico?.telefono || '',
          ciudad: foundVet.ciudad || parentClinic.recoleccion?.ciudad || 'Bogotá D.C.',
          loginAt: new Date().toISOString(),
        };

        this.saveSession(session);

        // Sincronizar pacientes en segundo plano para asegurar que la clínica tenga sus pacientes actualizados
        patientApi.syncKea().catch(() => {});

        return {
          success: true,
          session,
          clinic: parentClinic,
          vet: foundVet,
        };
      }

      // 2. AUTENTICACIÓN COMO CLÍNICA / PROPIETARIO
      if (!found) {
        return {
          success: false,
          message: `No se encontró ninguna veterinaria o médico registrado con la identificación o correo "${identifier}". Si eres un cliente nuevo, por favor completa el formulario de registro.`,
        };
      }

      const accessError = clinicAccessError(found);
      if (accessError) {
        return { success: false, message: accessError };
      }

      // Validación de Contraseña o PIN de acceso de la clínica
      const savedPass = String(found.contrasena || found.password || '').trim();
      const inputPass = String(password || '').trim();

      if (savedPass) {
        if (!inputPass) {
          return {
            success: false,
            message: 'Por favor ingresa tu contraseña o PIN de acceso para ingresar al portal.',
          };
        }
        if (inputPass !== savedPass) {
          return {
            success: false,
            message: 'La contraseña o PIN de acceso es incorrecto. Por favor verifica e intenta nuevamente.',
          };
        }
      }

      // Activar clínica en el sistema
      await clinicApi.setActiveClinic(found.id);

      const session = {
        clinicId: found.id,
        nombre: found.type === 'independiente' ? found.nombreMedico : found.nombreVeterinaria,
        nit: found.nit || found.cedula,
        type: found.type,
        isVeterinarioAsociado: false,
        email: found.correos?.facturacion || found.correos?.resultados || '',
        director: found.directorMedico?.nombre || found.nombreMedico || 'Responsable Médico',
        telefono: found.directorMedico?.telefono || found.administrativa?.telefonoPagos || '',
        ciudad: found.recoleccion?.ciudad || 'Bogotá D.C.',
        loginAt: new Date().toISOString(),
      };

      this.saveSession(session);

      // Sincronizar pacientes en segundo plano para asegurar que la clínica tenga sus pacientes actualizados
      patientApi.syncKea().catch(() => {});

      return {
        success: true,
        session,
        clinic: found,
      };
    } catch (err) {
      console.error('Error en authService.login:', err);
      return {
        success: false,
        message: err.message || 'Error inesperado al intentar iniciar sesión. Por favor intenta de nuevo.',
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

      const createdClinic = await clinicApi.createClinic(clinicPayload);
      await clinicApi.setActiveClinic(createdClinic.id);

      const session = {
        clinicId: createdClinic.id,
        nombre: createdClinic.nombreVeterinaria || createdClinic.nombreMedico || clientFormData.nombreEmpresa,
        nit: cleanNit,
        type: createdClinic.type,
        email: clientFormData.correoFacturacion,
        director: clientFormData.nombreDirectorMedico,
        telefono: clientFormData.telefonoDirectorMedico,
        ciudad: clientFormData.ciudad,
        loginAt: new Date().toISOString(),
      };

      this.saveSession(session);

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
