import { sessionVetName } from './vetNames.js';

/**
 * Datos de contacto de la veterinaria con sesión iniciada, para prellenar órdenes.
 * Nunca devuelve datos de relleno: si un dato no existe, queda vacío para que el usuario lo complete.
 */
const clean = (v) => String(v ?? '').trim();
const digits = (v) => clean(v).replace(/[^0-9]/g, '');

export function clinicContact(clinic, user) {
  const sedes = Array.isArray(clinic?.sedes) ? clinic.sedes : [];
  const sede = sedes.find((s) => s.esPrincipal) || sedes[0] || null;
  const recoleccion = clinic?.recoleccion || {};

  const nit = digits(clinic?.nit || clinic?.cedula || user?.nit);
  const nombre = clean(clinic?.nombreVeterinaria || clinic?.nombreMedico || user?.nombre);

  return {
    nombre,
    nit,
    ciudad: clean(sede?.ciudad || recoleccion.ciudad || clinic?.ciudad),
    direccion: clean(sede?.direccionFisica || recoleccion.direccionFisica || clinic?.direccion),
    sedeNombre: clean(sede?.nombreSede),
    telefono: clean(sede?.telefonoContacto || clinic?.directorMedico?.telefono || clinic?.telefono || clinic?.administrativa?.telefonoPagos || user?.telefono),
    correoResultados: clean(sede?.correoResultadosSede || clinic?.correos?.resultados || clinic?.email || user?.email),
    correoFacturacion: clean(clinic?.correos?.facturacion || clinic?.correos?.resultados || clinic?.email || user?.email),
    telefonoFacturacion: clean(clinic?.administrativa?.telefonoPagos || clinic?.directorMedico?.telefono || clinic?.telefono),
    vetNombre: sessionVetName(user, clinic),
    vetTarjeta: clean(user?.isVeterinarioAsociado ? user?.vetTarjetaProfesional : (clinic?.tarjetaProfesional || user?.tarjetaProfesional)),
  };
}

export default clinicContact;
