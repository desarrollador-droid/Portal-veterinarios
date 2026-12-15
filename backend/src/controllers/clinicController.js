import { clinicService } from '../services/clinicService.js';
import { startSession } from '../services/portalAuthService.js';

const MIN_PASSWORD = 6;
const onlyDigits = (v) => String(v || '').replace(/[^0-9]/g, '');
const cleanId = (v) => String(v || '').replace(/[^0-9A-Za-z]/g, '').toLowerCase();

// Campos que el portal no puede escribir directamente (los controla el sistema o el administrador)
const CLINIC_PROTECTED = ['id', 'veterinariosAsociados', 'adminControl', 'estado', 'esClinicaActiva', 'keaRecordId', 'intakeCode', 'intakeCodeUpdatedAt', 'contrasena', 'password', 'pin', 'tieneContrasena', 'createdAt'];
const VET_PROTECTED = ['id', 'keaId', 'veterinariaNit', 'observaciones', 'tieneContrasena', 'fechaVinculacion'];
const omit = (obj, keys) => {
  const out = { ...(obj || {}) };
  keys.forEach((k) => delete out[k]);
  return out;
};

export const clinicController = {
  /** La veterinaria de la sesión (GET / y GET /active) */
  getOwn(req, res) {
    const clinic = clinicService.getById(req.auth.clinicId);
    if (!clinic) return res.status(404).json({ success: false, message: 'Veterinaria no encontrada' });
    // GET / responde una lista (como antes), GET /active el objeto
    const isList = req.path === '/' || req.path === '';
    return res.json({ success: true, ...(isList ? { count: 1, data: [clinic] } : { data: clinic }) });
  },

  /** Búsqueda pública por NIT exacto para el autorregistro del médico: solo datos no sensibles */
  publicLookup(req, res) {
    const nit = onlyDigits(req.query.nit);
    if (nit.length < 5) return res.status(400).json({ success: false, message: 'Ingresa el NIT completo de la veterinaria.' });
    const clinic = clinicService.findByNit(nit);
    const blocked = clinic && ((clinic.adminControl?.estado || clinic.estado) === 'inactivo' || clinic.adminControl?.accesoPortal === false);
    if (!clinic || blocked) return res.status(404).json({ success: false, message: 'No encontramos una veterinaria activa con ese NIT.' });
    return res.json({
      success: true,
      data: {
        id: clinic.id,
        type: clinic.type,
        nit: clinic.nit || '',
        cedula: clinic.type === 'independiente' ? (clinic.cedula || '') : '',
        nombreVeterinaria: clinic.nombreVeterinaria || '',
        nombreMedico: clinic.nombreMedico || '',
        recoleccion: { ciudad: clinic.recoleccion?.ciudad || '' },
        sedes: (clinic.sedes || []).map((s) => ({ id: s.id, nombreSede: s.nombreSede })),
      },
    });
  },

  /** Registro público de una veterinaria o médico independiente: si trae contraseña, inicia la sesión */
  async registerPublic(req, res) {
    try {
      const body = omit(req.body, ['id', 'veterinariosAsociados', 'adminControl', 'estado', 'esClinicaActiva', 'keaRecordId', 'intakeCode']);
      const password = String(body.contrasena || body.password || body.pin || '').trim();
      if (password.length < MIN_PASSWORD) {
        return res.status(400).json({ success: false, message: `La contraseña debe tener mínimo ${MIN_PASSWORD} caracteres.` });
      }
      const nit = onlyDigits(body.type === 'independiente' ? (body.cedula || body.nit) : (body.nit || body.cedula));
      if (nit && clinicService.findByNit(nit)) {
        return res.status(409).json({
          success: false,
          code: 'ALREADY_REGISTERED',
          message: 'Ya existe una cuenta con ese NIT o cédula. Inicia sesión o usa "¿Olvidaste tu contraseña?".',
        });
      }
      const created = await clinicService.create(body);
      const { session } = startSession(created, null);
      return res.status(201).json({
        success: true,
        message: 'Cliente / Veterinaria registrado exitosamente en la base de datos de Kea Tools',
        data: created,
        session,
      });
    } catch (error) {
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  /** Autorregistro de un médico asociado: queda activo pero sin permisos hasta que la veterinaria lo apruebe */
  async selfRegisterVeterinarian(req, res) {
    try {
      const clinic = clinicService.getById(req.params.id);
      const blocked = clinic && ((clinic.adminControl?.estado || clinic.estado) === 'inactivo' || clinic.adminControl?.accesoPortal === false);
      if (!clinic || blocked) return res.status(404).json({ success: false, message: 'No encontramos una veterinaria activa con ese NIT.' });

      const b = req.body || {};
      const password = String(b.password || b.contrasena || '').trim();
      if (password.length < MIN_PASSWORD) {
        return res.status(400).json({ success: false, message: `La contraseña debe tener mínimo ${MIN_PASSWORD} caracteres.` });
      }
      const email = String(b.email || '').trim().toLowerCase();
      if (!email.includes('@')) return res.status(400).json({ success: false, message: 'Ingresa un correo electrónico válido.' });
      if (!String(b.cedula || '').trim()) return res.status(400).json({ success: false, message: 'La cédula es obligatoria.' });

      const dup = (clinic.veterinariosAsociados || []).find((v) =>
        (cleanId(b.tarjetaProfesional) && cleanId(v.tarjetaProfesional) === cleanId(b.tarjetaProfesional))
        || (onlyDigits(b.cedula) && onlyDigits(v.cedula) === onlyDigits(b.cedula))
        || (email && String(v.email || '').trim().toLowerCase() === email));
      if (dup) {
        return res.status(409).json({
          success: false,
          code: 'ALREADY_REGISTERED',
          message: 'Ya estás registrado en esta veterinaria. Inicia sesión o usa "¿Olvidaste tu contraseña?".',
        });
      }

      const sede = (clinic.sedes || []).find((s) => s.id === b.sedeId) || clinic.sedes?.[0];
      await clinicService.addVeterinarian(clinic.id, {
        nombre: String(b.nombre || '').trim(),
        cedula: String(b.cedula || '').trim(),
        tarjetaProfesional: String(b.tarjetaProfesional || '').trim(),
        especialidad: String(b.especialidad || '').trim() || 'Medicina General',
        email,
        telefono: String(b.telefono || '').trim(),
        password,
        rol: 'veterinario_planta',
        sedeId: sede?.id || '',
        sedeNombre: sede?.nombreSede || 'Sede Principal',
        estado: 'activo',
        accesoPendiente: true,
        permisos: {},
        fechaSolicitud: new Date().toISOString(),
      });
      // No se devuelve la veterinaria: quien se registra todavía no tiene acceso a sus datos
      return res.status(201).json({ success: true, message: 'Registro recibido. Tu veterinaria debe asignarte permisos.' });
    } catch (error) {
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  getIntakeCode(req, res) {
    try {
      res.json({ success: true, data: clinicService.getIntakeCode(req.params.id) });
    } catch (error) {
      res.status(404).json({ success: false, message: error.message });
    }
  },

  regenerateIntakeCode(req, res) {
    try {
      res.json({ success: true, data: clinicService.getIntakeCode(req.params.id, { regenerate: true }) });
    } catch (error) {
      res.status(404).json({ success: false, message: error.message });
    }
  },

  getAll(req, res) {
    try {
      const { search, type, status } = req.query;
      // El código del QR de pre-registro no se incluye en el listado general
      const data = clinicService.getAll({ search, type, status }).map(({ intakeCode, ...c }) => c);
      res.json({
        success: true,
        count: data.length,
        data,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error al consultar veterinarias registradas',
        error: error.message,
      });
    }
  },

  getById(req, res) {
    try {
      const { id } = req.params;
      const clinic = clinicService.getById(id);
      if (!clinic) {
        return res.status(404).json({
          success: false,
          message: `Veterinaria con ID '${id}' no encontrada`,
        });
      }
      res.json({
        success: true,
        data: clinic,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error al consultar perfil de veterinaria',
        error: error.message,
      });
    }
  },

  getActive(req, res) {
    try {
      const clinicId = req.query.clinicId || req.headers['x-clinic-id'];
      const nit = req.query.nit || req.headers['x-clinic-nit'];
      const clinic = clinicService.getActiveClinic({ clinicId, nit });
      res.json({
        success: true,
        data: clinic,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error al obtener la veterinaria activa',
        error: error.message,
      });
    }
  },

  setActive(req, res) {
    try {
      const { id } = req.params;
      const updated = clinicService.setActiveClinic(id);
      res.json({
        success: true,
        message: 'Veterinaria activada exitosamente para la sesión',
        data: updated,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  async create(req, res) {
    try {
      const created = await clinicService.create(req.body);
      res.status(201).json({
        success: true,
        message: 'Cliente / Veterinaria registrado exitosamente en la base de datos de Kea Tools',
        data: created,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  async syncKea(req, res) {
    try {
      const result = await clinicService.syncFromKea();
      // Solo se devuelve la veterinaria de la sesión, nunca el listado completo
      const own = clinicService.getById(req.auth.clinicId);
      res.json({
        success: true,
        message: `Sincronización con Kea Tools DB completada.`,
        data: { success: result?.success !== false, syncedCount: result?.syncedCount || 0, clinics: own ? [own] : [] },
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error al sincronizar veterinarias desde Kea Tools',
        error: error.message,
      });
    }
  },

  async update(req, res) {
    try {
      const { id } = req.params;
      const updated = await clinicService.update(id, omit(req.body, CLINIC_PROTECTED));
      res.json({
        success: true,
        message: 'Perfil de veterinaria actualizado exitosamente',
        data: updated,
      });
    } catch (error) {
      res.status(error.status >= 400 && error.status < 600 ? error.status : 400).json({
        success: false,
        message: error.message,
      });
    }
  },

  delete(req, res) {
    try {
      const { id } = req.params;
      clinicService.delete(id);
      res.json({
        success: true,
        message: 'Veterinaria eliminada exitosamente',
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  // --- GESTIÓN DE SEDES ---
  addSede(req, res) {
    try {
      const { id } = req.params;
      const updated = clinicService.addSede(id, req.body);
      res.status(201).json({
        success: true,
        message: 'Sede agregada exitosamente',
        data: updated,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  updateSede(req, res) {
    try {
      const { id, sedeId } = req.params;
      const updated = clinicService.updateSede(id, sedeId, req.body);
      res.json({
        success: true,
        message: 'Sede actualizada exitosamente',
        data: updated,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  deleteSede(req, res) {
    try {
      const { id, sedeId } = req.params;
      const updated = clinicService.deleteSede(id, sedeId);
      res.json({
        success: true,
        message: 'Sede eliminada exitosamente',
        data: updated,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  // --- GESTIÓN DE VETERINARIOS ASOCIADOS ---
  async addVeterinarian(req, res) {
    try {
      const { id } = req.params;
      const updated = await clinicService.addVeterinarian(id, omit(req.body, ['id', 'keaId', 'veterinariaNit', 'tieneContrasena']));
      res.status(201).json({
        success: true,
        message: 'Veterinario asociado agregado exitosamente',
        data: updated,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  async updateVeterinarian(req, res) {
    try {
      const { id, vetId } = req.params;
      const updated = await clinicService.updateVeterinarian(id, vetId, omit(req.body, VET_PROTECTED));
      res.json({
        success: true,
        message: 'Veterinario asociado actualizado exitosamente',
        data: updated,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  async syncVeterinarians(req, res) {
    try {
      const { id } = req.params;
      const result = await clinicService.syncVeterinariansForClinic(id);
      res.json({
        success: true,
        message: 'Veterinarios sincronizados exitosamente desde Kea Tools DB',
        data: result,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  async toggleVeterinarianStatus(req, res) {
    try {
      const { id, vetId } = req.params;
      const result = clinicService.toggleVeterinarianStatus(id, vetId);
      await clinicService.syncVeterinarianEstadoToKea(result.vet, result.vet.estado);
      res.json({
        success: true,
        message: `Usuario de ${result.vet.nombre} ${result.vet.estado === 'activo' ? 'activado' : 'desactivado'} exitosamente`,
        data: result.clinic,
        vet: result.vet,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  async deleteVeterinarian(req, res) {
    try {
      const { id, vetId } = req.params;
      const removedVet = (clinicService.getById(id)?.veterinariosAsociados || []).find((v) => v.id === vetId);
      const updated = clinicService.deleteVeterinarian(id, vetId);
      await clinicService.syncVeterinarianEstadoToKea(removedVet, 'inactivo');
      res.json({
        success: true,
        message: 'Veterinario asociado desvinculado exitosamente',
        data: updated,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  async blockVeterinarian(req, res) {
    try {
      const { id, vetId } = req.params;
      const { motivoBloqueo, bloqueadoPor } = req.body;
      const result = clinicService.blockVeterinarian(id, vetId, { motivoBloqueo, bloqueadoPor });
      await clinicService.syncVeterinarianEstadoToKea(result.vet, 'bloqueado');
      res.json({
        success: true,
        message: `Acceso de ${result.vet.nombre} bloqueado exitosamente`,
        data: result.clinic,
        vet: result.vet,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  async unblockVeterinarian(req, res) {
    try {
      const { id, vetId } = req.params;
      const result = clinicService.unblockVeterinarian(id, vetId);
      await clinicService.syncVeterinarianEstadoToKea(result.vet, 'activo');
      res.json({
        success: true,
        message: `Acceso de ${result.vet.nombre} restablecido exitosamente`,
        data: result.clinic,
        vet: result.vet,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  async updateVeterinarianPermissions(req, res) {
    try {
      const { id, vetId } = req.params;
      const { permisos, rol, aprobar } = req.body;
      const result = await clinicService.updateVeterinarianPermissions(id, vetId, { permisos, rol, aprobar: Boolean(aprobar) });
      res.json({
        success: true,
        message: `Permisos de ${result.vet.nombre} actualizados exitosamente`,
        data: result.clinic,
        vet: result.vet,
        keaSync: result.keaSync,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },

  assignVeterinarianSedes(req, res) {
    try {
      const { id, vetId } = req.params;
      const result = clinicService.assignVeterinarianSedes(id, vetId, req.body);
      res.json({
        success: true,
        message: `Asignación de sedes de ${result.vet.nombre} actualizada exitosamente`,
        data: result.clinic,
        vet: result.vet,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
    }
  },
};
