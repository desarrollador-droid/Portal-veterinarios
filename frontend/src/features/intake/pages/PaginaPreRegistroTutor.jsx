import React, { useEffect, useMemo, useState } from 'react';
import { intakeApi } from '../services/intakeApi.js';
import { colombiaGeoApi } from '../../dashboard/services/colombiaGeoApi.js';
import { DOCUMENT_TYPES, DOG_BREEDS, CAT_BREEDS } from '../../dashboard/data/patientFormOptions.js';

const EMPTY = {
  ownerFirstName: '',
  ownerLastName: '',
  ownerDocumentType: 'C.C.',
  ownerDocumentNumber: '',
  ownerPhone: '',
  ownerEmail: '',
  ownerDepartment: '',
  ownerCity: '',
  ownerAddress: '',
  name: '',
  species: '',
  otherSpecies: '',
  breed: '',
  sex: '',
  birthDate: '',
  weight: '',
  isSterilized: null,
  hasAllergies: false,
  allergies: '',
  consent: false,
  website: '', // campo trampa para bots (oculto)
};

const todayIso = () => new Date().toISOString().slice(0, 10);

/** Validación en el navegador (el servidor vuelve a validar todo) */
function validate(f) {
  const e = {};
  if (f.ownerFirstName.trim().length < 2) e.ownerFirstName = 'Escribe tus nombres.';
  if (f.ownerLastName.trim().length < 2) e.ownerLastName = 'Escribe tus apellidos.';
  if (f.ownerDocumentType === 'C.C.') {
    if (!/^\d{10}$/.test(f.ownerDocumentNumber)) e.ownerDocumentNumber = 'La cédula debe tener 10 números.';
  } else if (f.ownerDocumentNumber.replace(/[^0-9A-Za-z]/g, '').length < 4) {
    e.ownerDocumentNumber = 'Escribe tu número de documento.';
  }
  if (!/^\d{10}$/.test(f.ownerPhone)) e.ownerPhone = 'El celular debe tener 10 números.';
  if (f.ownerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.ownerEmail.trim())) e.ownerEmail = 'El correo no es válido.';
  if (!f.ownerDepartment) e.ownerDepartment = 'Selecciona el departamento.';
  if (!f.ownerCity) e.ownerCity = 'Selecciona la ciudad o municipio.';
  if (!f.name.trim()) e.name = 'Escribe el nombre de tu mascota.';
  if (!f.species) e.species = 'Selecciona la especie.';
  if (f.species === 'Otro' && f.otherSpecies.trim().length < 2) e.otherSpecies = '¿Qué especie es?';
  if (!f.sex) e.sex = 'Selecciona el sexo.';
  if (!f.birthDate) e.birthDate = 'Indica la fecha de nacimiento (aproximada si no la sabes).';
  else if (f.birthDate > todayIso()) e.birthDate = 'La fecha no puede ser futura.';
  if (f.weight && !(Number(String(f.weight).replace(',', '.')) > 0)) e.weight = 'Escribe el peso en kilos.';
  if (f.hasAllergies && f.allergies.trim().length < 2) e.allergies = '¿A qué es alérgica tu mascota?';
  if (!f.consent) e.consent = 'Debes autorizar el tratamiento de datos para continuar.';
  return e;
}

const inputCls = (hasError) =>
  `w-full px-3.5 py-3 rounded-xl border text-[15px] bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#6F2BCC] ${hasError ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'}`;

function Field({ label, required, error, hint, children, id }) {
  return (
    <div id={id}>
      <label className="block text-sm font-bold text-slate-700 mb-1.5">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-semibold text-rose-600 mt-1">{error}</p>
      ) : hint ? (
        <p className="text-xs text-slate-400 mt-1">{hint}</p>
      ) : null}
    </div>
  );
}

function Choice({ options, value, onChange, hasError }) {
  return (
    <div className={`grid gap-2 ${options.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          onClick={() => onChange(o.value)}
          className={`py-3 rounded-xl text-sm font-bold border transition-all cursor-pointer ${
            value === o.value
              ? 'bg-[#6F2BCC] border-[#6F2BCC] text-white shadow-sm'
              : `bg-white text-slate-700 ${hasError ? 'border-rose-400' : 'border-slate-200'}`
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function PaginaPreRegistroTutor({ code }) {
  const [clinic, setClinic] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [done, setDone] = useState(null);
  const [cities, setCities] = useState([]);

  const departments = useMemo(() => colombiaGeoApi.getDepartmentsSync().map((d) => d.name), []);
  const breeds = form.species === 'Canino' ? DOG_BREEDS : form.species === 'Felino' ? CAT_BREEDS : [];

  useEffect(() => {
    document.title = 'Pre-registro de tu mascota';
    if (!code) {
      setLoadError('El enlace de registro no es válido. Pide a tu veterinaria el código QR actualizado.');
      return;
    }
    intakeApi.getClinic(code).then(setClinic).catch((err) => setLoadError(err.message));
  }, [code]);

  useEffect(() => {
    if (!form.ownerDepartment) {
      setCities([]);
      return;
    }
    setCities(colombiaGeoApi.getCitiesByDepartmentSync(form.ownerDepartment));
    let active = true;
    colombiaGeoApi.getCitiesByDepartment(form.ownerDepartment)
      .then((list) => { if (active && list.length) setCities(list); })
      .catch(() => {});
    return () => { active = false; };
  }, [form.ownerDepartment]);

  const set = (name, value) => {
    setForm((prev) => {
      const next = { ...prev, [name]: value };
      if (name === 'ownerDepartment') next.ownerCity = '';
      if (name === 'species') {
        next.breed = '';
        if (value !== 'Otro') next.otherSpecies = '';
      }
      if (name === 'hasAllergies' && !value) next.allergies = '';
      return next;
    });
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    const found = validate(form);
    setErrors(found);
    const firstKey = Object.keys(found)[0];
    if (firstKey) {
      document.getElementById(`f-${firstKey}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await intakeApi.submit(code, {
        ...form,
        weight: String(form.weight).replace(',', '.'),
      });
      setDone(res);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err.fieldErrors) {
        setErrors(err.fieldErrors);
        const k = Object.keys(err.fieldErrors)[0];
        document.getElementById(`f-${k}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const header = (
    <div className="bg-[#2B017C] text-white px-4 min-[380px]:px-5 pt-6 sm:pt-8 pb-10">
      <div className="max-w-xl mx-auto">
        <div className="text-xs font-bold uppercase tracking-widest text-[#01FADA]">Pre-registro de paciente</div>
        <h1 className="text-xl min-[380px]:text-2xl font-extrabold mt-1 break-words">{clinic?.nombre || 'Tu veterinaria'}</h1>
        {clinic?.ciudad && <p className="text-sm text-purple-200 mt-0.5">{clinic.ciudad}</p>}
      </div>
    </div>
  );

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 text-center shadow-sm">
          <div className="text-4xl mb-3">🔗</div>
          <h1 className="text-lg font-extrabold text-slate-900">No pudimos abrir el registro</h1>
          <p className="text-sm text-slate-600 mt-2">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!clinic) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm font-semibold text-slate-500">
        Cargando…
      </div>
    );
  }

  if (done) {
    return (
      <div className="min-h-screen bg-slate-50">
        {header}
        <div className="max-w-xl mx-auto px-3 min-[380px]:px-5 -mt-6 pb-10">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 text-center shadow-sm">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center text-3xl">✓</div>
            <h2 className="text-xl font-extrabold text-slate-900 mt-4">
              {done.duplicate ? 'Ya teníamos este registro' : '¡Registro recibido!'}
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              {done.duplicate
                ? `${form.name} ya está pre-registrado en ${done.veterinaria}. No necesitas enviarlo de nuevo.`
                : `Los datos de ${form.name} quedaron registrados en ${done.veterinaria}. El equipo médico los revisará en la cita.`}
            </p>
            <button
              type="button"
              onClick={() => { setDone(null); setForm({ ...EMPTY, ...Object.fromEntries(Object.entries(form).filter(([k]) => k.startsWith('owner'))) }); setErrors({}); }}
              className="mt-6 w-full py-3 rounded-xl border-2 border-[#6F2BCC] text-[#6F2BCC] font-bold text-sm cursor-pointer"
            >
              Registrar otra mascota
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {header}
      <form onSubmit={handleSubmit} noValidate className="max-w-xl mx-auto px-3 min-[380px]:px-5 -mt-6 pb-12 space-y-4 sm:space-y-5">
        <div className="bg-white rounded-3xl border border-slate-200 p-4 min-[380px]:p-5 shadow-sm text-sm text-slate-600 leading-relaxed">
          Llena estos datos antes de tu cita para agilizar la atención. Solo toma un par de minutos.
          Los campos con <span className="text-rose-500 font-bold">*</span> son obligatorios.
        </div>

        {/* Campo trampa para bots: invisible para las personas */}
        <input
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={form.website}
          onChange={(e) => set('website', e.target.value)}
          className="hidden"
          aria-hidden="true"
        />

        {/* TUTOR */}
        <section className="bg-white rounded-3xl border border-slate-200 p-4 min-[380px]:p-5 shadow-sm space-y-4">
          <h2 className="text-base font-extrabold text-[#2B017C]">👤 Tus datos</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field id="f-ownerFirstName" label="Nombres" required error={errors.ownerFirstName}>
              <input className={inputCls(errors.ownerFirstName)} value={form.ownerFirstName} onChange={(e) => set('ownerFirstName', e.target.value)} autoComplete="given-name" maxLength={60} />
            </Field>
            <Field id="f-ownerLastName" label="Apellidos" required error={errors.ownerLastName}>
              <input className={inputCls(errors.ownerLastName)} value={form.ownerLastName} onChange={(e) => set('ownerLastName', e.target.value)} autoComplete="family-name" maxLength={60} />
            </Field>
          </div>
          <div className="grid grid-cols-[110px_1fr] max-sm:grid-cols-[124px_minmax(0,1fr)] gap-3">
            <Field id="f-ownerDocumentType" label="Documento" required error={errors.ownerDocumentType}>
              <select className={inputCls(errors.ownerDocumentType)} value={form.ownerDocumentType} onChange={(e) => set('ownerDocumentType', e.target.value)}>
                {DOCUMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            <Field id="f-ownerDocumentNumber" label="Número" required error={errors.ownerDocumentNumber}>
              <input className={inputCls(errors.ownerDocumentNumber)} value={form.ownerDocumentNumber} onChange={(e) => set('ownerDocumentNumber', form.ownerDocumentType === 'C.C.' ? e.target.value.replace(/\D/g, '').slice(0, 10) : e.target.value)} inputMode="numeric" maxLength={form.ownerDocumentType === 'C.C.' ? 10 : 20} placeholder={form.ownerDocumentType === 'C.C.' ? '10 números' : ''} />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field id="f-ownerPhone" label="Celular" required error={errors.ownerPhone}>
              <input className={inputCls(errors.ownerPhone)} value={form.ownerPhone} onChange={(e) => set('ownerPhone', e.target.value.replace(/\D/g, '').slice(0, 10))} type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} placeholder="10 números" />
            </Field>
            <Field id="f-ownerEmail" label="Correo electrónico" error={errors.ownerEmail} hint="Para enviarte información de tu mascota">
              <input className={inputCls(errors.ownerEmail)} value={form.ownerEmail} onChange={(e) => set('ownerEmail', e.target.value)} type="email" inputMode="email" autoComplete="email" maxLength={120} />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field id="f-ownerDepartment" label="Departamento" required error={errors.ownerDepartment}>
              <select className={inputCls(errors.ownerDepartment)} value={form.ownerDepartment} onChange={(e) => set('ownerDepartment', e.target.value)}>
                <option value="">Selecciona…</option>
                {departments.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </Field>
            <Field id="f-ownerCity" label="Ciudad o municipio" required error={errors.ownerCity}>
              <select className={inputCls(errors.ownerCity)} value={form.ownerCity} onChange={(e) => set('ownerCity', e.target.value)} disabled={!form.ownerDepartment}>
                <option value="">{form.ownerDepartment ? 'Selecciona…' : 'Primero el departamento'}</option>
                {cities.map((c) => <option key={c.id || c.name} value={c.name}>{c.name}</option>)}
              </select>
            </Field>
          </div>
          <Field id="f-ownerAddress" label="Dirección" error={errors.ownerAddress}>
            <input className={inputCls(errors.ownerAddress)} value={form.ownerAddress} onChange={(e) => set('ownerAddress', e.target.value)} autoComplete="street-address" maxLength={150} />
          </Field>
        </section>

        {/* MASCOTA */}
        <section className="bg-white rounded-3xl border border-slate-200 p-4 min-[380px]:p-5 shadow-sm space-y-4">
          <h2 className="text-base font-extrabold text-[#2B017C]">🐾 Tu mascota</h2>
          <Field id="f-name" label="Nombre" required error={errors.name}>
            <input className={inputCls(errors.name)} value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={40} />
          </Field>
          <Field id="f-species" label="Especie" required error={errors.species}>
            <Choice
              options={[{ value: 'Canino', label: '🐶 Perro' }, { value: 'Felino', label: '🐱 Gato' }, { value: 'Otro', label: '🐾 Otro' }]}
              value={form.species}
              onChange={(v) => set('species', v)}
              hasError={errors.species}
            />
          </Field>
          {form.species === 'Otro' && (
            <Field id="f-otherSpecies" label="¿Qué especie?" required error={errors.otherSpecies}>
              <input className={inputCls(errors.otherSpecies)} value={form.otherSpecies} onChange={(e) => set('otherSpecies', e.target.value)} placeholder="Ej. conejo, hurón, ave…" maxLength={40} />
            </Field>
          )}
          {form.species && (
            <Field id="f-breed" label="Raza" error={errors.breed}>
              {breeds.length > 0 ? (
                <select className={inputCls(errors.breed)} value={form.breed} onChange={(e) => set('breed', e.target.value)}>
                  <option value="">No sé / Criollo</option>
                  {breeds.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              ) : (
                <input className={inputCls(errors.breed)} value={form.breed} onChange={(e) => set('breed', e.target.value)} maxLength={60} />
              )}
            </Field>
          )}
          <Field id="f-sex" label="Sexo" required error={errors.sex}>
            <Choice
              options={[{ value: 'Hembra', label: 'Hembra' }, { value: 'Macho', label: 'Macho' }]}
              value={form.sex}
              onChange={(v) => set('sex', v)}
              hasError={errors.sex}
            />
          </Field>
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3 [&>div]:min-w-0">
            <Field id="f-birthDate" label="Fecha de nacimiento" required error={errors.birthDate} hint="Aproximada si no la sabes">
              <input className={`${inputCls(errors.birthDate)} max-sm:min-w-0 max-sm:min-h-[3.125rem] max-sm:appearance-none max-sm:[&::-webkit-date-and-time-value]:text-left`} type="date" max={todayIso()} value={form.birthDate} onChange={(e) => set('birthDate', e.target.value)} />
            </Field>
            <Field id="f-weight" label="Peso (kg)" error={errors.weight} hint="Si lo sabes">
              <input className={inputCls(errors.weight)} value={form.weight} onChange={(e) => set('weight', e.target.value.replace(/[^0-9.,]/g, ''))} inputMode="decimal" maxLength={6} />
            </Field>
          </div>
          <Field id="f-isSterilized" label="¿Está esterilizada/o?" error={errors.isSterilized}>
            <Choice
              options={[{ value: true, label: 'Sí' }, { value: false, label: 'No' }, { value: null, label: 'No sé' }]}
              value={form.isSterilized}
              onChange={(v) => set('isSterilized', v)}
            />
          </Field>
          <Field id="f-hasAllergies" label="¿Tiene alergias conocidas?">
            <Choice
              options={[{ value: true, label: 'Sí' }, { value: false, label: 'No' }]}
              value={form.hasAllergies}
              onChange={(v) => set('hasAllergies', v)}
            />
          </Field>
          {form.hasAllergies && (
            <Field id="f-allergies" label="¿A qué es alérgica/o?" required error={errors.allergies}>
              <input className={inputCls(errors.allergies)} value={form.allergies} onChange={(e) => set('allergies', e.target.value)} placeholder="Ej. penicilina, pollo…" maxLength={200} />
            </Field>
          )}
        </section>

        {/* AUTORIZACIÓN DE DATOS */}
        <section id="f-consent" className={`bg-white rounded-3xl border p-4 min-[380px]:p-5 shadow-sm ${errors.consent ? 'border-rose-400' : 'border-slate-200'}`}>
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={form.consent}
              onChange={(e) => set('consent', e.target.checked)}
              className="mt-1 w-5 h-5 accent-[#6F2BCC] shrink-0"
            />
            <span className="text-[13px] text-slate-600 leading-relaxed">
              Autorizo a <strong>{clinic.nombre}</strong> y a su laboratorio aliado On Site Diagnostic a tratar mis datos personales
              y los de mi mascota para la atención veterinaria, el registro clínico y el contacto relacionado con el servicio,
              conforme a la Ley 1581 de 2012. Puedo conocer, actualizar o rectificar mis datos o revocar esta autorización
              comunicándome con la veterinaria.
            </span>
          </label>
          {errors.consent && <p className="text-xs font-semibold text-rose-600 mt-2">{errors.consent}</p>}
        </section>

        {submitError && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-semibold text-rose-700">
            {submitError}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-4 rounded-2xl bg-[#6F2BCC] hover:bg-[#5b20a8] text-white text-base font-extrabold shadow-lg shadow-[#6F2BCC]/30 cursor-pointer disabled:opacity-60"
        >
          {submitting ? 'Enviando…' : 'Enviar registro'}
        </button>
      </form>
    </div>
  );
}
