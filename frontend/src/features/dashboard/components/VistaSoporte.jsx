import React, { useState } from 'react';
import { LOGISTICS_PHONE, LOGISTICS_PHONE_DISPLAY } from '../utils/orderEditWindow.js';

// Contacto de logística: el chat abre WhatsApp con el mismo número de "Llámanos"
const SUPPORT_HOURS = 'Lun–Sáb 9:15 a.m.–5:15 p.m.';
const SUPPORT_EMAIL = 'soporte_logistica@osdiagnostic.com';
const LOGISTICS_WHATSAPP_URL = `https://wa.me/57${LOGISTICS_PHONE}?text=${encodeURIComponent('Hola, tengo una consulta sobre la ruta o las muestras de una solicitud.')}`;

// Soporte de la plataforma (uso del portal, accesos, errores): canal aparte del de logística
const PLATFORM_EMAIL = 'desarrollador@osdiagnostic.com';
const PLATFORM_PHONE = '3010587363';
const PLATFORM_PHONE_DISPLAY = '301 058 7363';
const PLATFORM_WHATSAPP_URL = `https://wa.me/57${PLATFORM_PHONE}?text=${encodeURIComponent('Hola, tengo una consulta sobre el portal de veterinarios.')}`;

// Preguntas frecuentes estructuradas según Figma
const FAQ_CATEGORIES = [
  {
    id: 'plataforma',
    title: 'SOBRE LA PLATAFORMA',
    items: [
      {
        id: 'p1',
        question: 'Olvidé mi contraseña, ¿cómo entro?',
        answer:
          'En la pantalla de inicio de sesión pulsa "¿Olvidaste tu contraseña?" y sigue los pasos: te llegará un correo para crear una nueva. Si no te llega o no puedes entrar, escribe a soporte de la plataforma.',
      },
      {
        id: 'p2',
        question: 'Dejé una solicitud de examen a medias, ¿la perdí?',
        answer:
          'No. Al salir de una solicitud sin terminar, el portal te pregunta si quieres guardarla en borradores. Los borradores quedan en la ficha del paciente y se ven desde cualquier computador de tu veterinaria: pulsa "Continuar" para seguir donde ibas.',
      },
      {
        id: 'p3',
        question: '¿Dónde veo lo que escogí en una solicitud ya enviada?',
        answer:
          'En la ficha del paciente o en Seguimiento, con el botón "Ver detalle de la solicitud". Ahí aparece todo lo que se escogió al pedir el examen.',
      },
      {
        id: 'p4',
        question: '¿Cómo funciona el dictado por voz?',
        answer:
          'En la solicitud de examen qPCR y en el registro de consulta, pulsa "Grabar" y dicta la información: el portal la escribe en el formulario mientras hablas. Revisa los datos antes de enviar. El audio de cada dictado y su transcripción quedan guardados en la ficha del paciente, en la pestaña de documentos.',
      },
      {
        id: 'p5',
        question: 'Algo no funciona en el portal, ¿a quién le escribo?',
        answer:
          'A soporte de la plataforma, por WhatsApp o correo (abajo, en "Contacto directo"). Cuéntanos qué estabas haciendo y, si puedes, adjunta una captura de pantalla. Las dudas sobre la ruta o las muestras van a logística.',
      },
    ],
  },
  {
    id: 'muestras',
    title: 'SOBRE LAS MUESTRAS',
    items: [
      {
        id: 'm1',
        question: '¿Cuánto tiempo tarda en llegar el repartidor?',
        answer:
          'El repartidor puede tardar de 45 a 90 minutos hábiles en llegar después de confirmada la orden, según su ubicación. No hay seguimiento del mensajero en tiempo real: en el módulo de Seguimiento ves el estado de la orden paso a paso, como en un domicilio (orden creada, recolección, recepción en el laboratorio, resultados).',
      },
      {
        id: 'm2',
        question: '¿Qué hago si la muestra no fue tomada correctamente?',
        answer:
          'Comunícate de inmediato con logística por WhatsApp o por teléfono antes de que el repartidor recoja el paquete. Si la muestra ya llegó a recepción y no cumple los criterios de calidad molecular (hisopo seco, volumen insuficiente o medio inadecuado), te notificaremos vía portal para autorizar una nueva toma sin costo adicional de procesamiento.',
      },
      {
        id: 'm3',
        question: '¿Cuánto tiempo puede conservarse la muestra antes de ser entregada?',
        answer:
          'Para muestras moleculares en medio de transporte viral/bacteriano qPCR, se recomienda mantener en refrigeración (2°C a 8°C) por un máximo de 24 a 48 horas antes de la entrega al mensajero. Nunca congelar hisopados a menos que el protocolo del panel específico lo indique.',
      },
    ],
  },
  {
    id: 'resultados',
    title: 'SOBRE LOS RESULTADOS',
    items: [
      {
        id: 'r1',
        question: '¿Cómo descargo un resultado en PDF?',
        // Texto textual idéntico a Figma
        answer:
          "En la ficha del paciente, en la sección 'Historial de exámenes', encontrarás un botón de descarga junto a cada resultado disponible.",
      },
      {
        id: 'r2',
        question: '¿Puedo cambiar el perfil solicitado después de crear la orden?',
        answer:
          'Sí, durante los primeros 20 minutos después de crear la orden y mientras siga en "Orden creada", desde la ficha del paciente. Por cada perfil se permite un solo cambio de agente sin costo. Si necesitas más, el primer adicional (otro cambio o un agente agregado) cuesta $30.000 y el segundo se cobra al valor neto del agente; no se permiten más cambios en ese perfil. Pasado ese tiempo, comunícate con logística.',
      },
      {
        id: 'r3',
        question: '¿Cuándo están disponibles los resultados?',
        answer:
          'Los paneles qPCR urgentes se emiten en un lapso de 6 a 12 horas hábiles tras el ingreso a laboratorio. Los paneles estándar están disponibles entre 24 y 48 horas. Recibirás una notificación en el portal y copia en tu correo registrado.',
      },
    ],
  },
  {
    id: 'facturacion',
    title: 'SOBRE FACTURACIÓN',
    items: [
      {
        id: 'f1',
        question: '¿Cómo se genera la factura del examen?',
        answer:
          'La factura se emite después de que salen los resultados del examen. Por ahora no hay tarifas especiales para pacientes con VetPlus.',
      },
      {
        id: 'f2',
        question: '¿Hay costos adicionales si el repartidor no puede recoger la muestra?',
        answer:
          'No. Si el repartidor no puede recoger la muestra (por ejemplo, la clínica está cerrada o la muestra no está lista), se reprograma una segunda recogida sin costo. Para coordinarla, comunícate con logística.',
      },
    ],
  },
];

export default function VistaSoporte() {
  const [searchTerm, setSearchTerm] = useState('');
  // r1 abierto por defecto tal como en la captura 2 de Figma
  const [openItems, setOpenItems] = useState({ r1: true });
  const [activeLegalModal, setActiveLegalModal] = useState(null); // 'terms' | 'privacy' | null

  const toggleAccordion = (id) => {
    setOpenItems((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  // El chat es el WhatsApp de logística (pestaña nueva, sin salir del portal)
  const openLogisticsChat = () => {
    window.open(LOGISTICS_WHATSAPP_URL, '_blank', 'noopener,noreferrer');
  };
  const openPlatformChat = () => {
    window.open(PLATFORM_WHATSAPP_URL, '_blank', 'noopener,noreferrer');
  };

  // Filtrado de preguntas frecuentes
  const filteredCategories = FAQ_CATEGORIES.map((cat) => {
    const matchingItems = cat.items.filter(
      (item) =>
        item.question.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.answer.toLowerCase().includes(searchTerm.toLowerCase())
    );
    return {
      ...cat,
      items: matchingItems,
    };
  }).filter((cat) => cat.items.length > 0);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 font-body animate-in fade-in duration-150">
      {/* 1. ENCABEZADO DE SECCIÓN (Idéntico a Figma) */}
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1a2b49] dark:text-white tracking-tight">
          Ayuda y soporte
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Encuentra respuestas o contáctanos directamente
        </p>
      </div>

      {/* 2. BARRA DE BÚSQUEDA (Idéntica a Figma) */}
      <div className="relative mb-8">
        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-sky-500">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.2"
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Buscar en preguntas frecuentes..."
          className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-sky-100 dark:border-[#2a2048] bg-white dark:bg-[#15102a] text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#01FADA] focus:border-transparent text-sm sm:text-base shadow-xs transition-all"
        />
        {searchTerm && (
          <button
            onClick={() => setSearchTerm('')}
            className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-semibold"
          >
            Limpiar
          </button>
        )}
      </div>

      {/* 3. LISTADO DE PREGUNTAS FRECUENTES POR CATEGORÍA (ACORDEONES) */}
      <div className="space-y-6">
        {filteredCategories.length === 0 ? (
          <div className="bg-white dark:bg-[#15102a] border border-sky-100 dark:border-[#2a2048] rounded-2xl p-8 text-center">
            <div className="w-12 h-12 mx-auto rounded-full bg-purple-50 dark:bg-purple-950/40 text-[#6F2BCC] flex items-center justify-center text-xl mb-3">
              🔍
            </div>
            <h3 className="font-bold text-slate-800 dark:text-white mb-1">
              No encontramos resultados para "{searchTerm}"
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-4">
              Intenta con otra palabra clave o escríbenos por el canal que corresponde a tu duda.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                onClick={openPlatformChat}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#6F2BCC] text-white text-xs font-bold hover:bg-[#5b20a8] transition-colors cursor-pointer"
              >
                <span>💻</span> Soporte de la plataforma
              </button>
              <button
                onClick={openLogisticsChat}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#6F2BCC]/40 text-[#6F2BCC] dark:text-[#01FADA] text-xs font-bold hover:bg-[#6F2BCC]/[0.06] transition-colors cursor-pointer"
              >
                <span>🚚</span> Logística (ruta y muestras)
              </button>
            </div>
          </div>
        ) : (
          filteredCategories.map((category) => (
            <div key={category.id} className="space-y-2">
              {/* Título de Categoría: SOBRE LAS MUESTRAS, etc. */}
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                {category.title}
              </div>

              {/* Contenedor tipo Tarjeta con acordeones interiores */}
              <div className="bg-white dark:bg-[#15102a] border border-sky-100 dark:border-[#2a2048] rounded-2xl shadow-xs overflow-hidden divide-y divide-sky-100/70 dark:divide-[#2a2048]">
                {category.items.map((item) => {
                  const isOpen = !!openItems[item.id];
                  return (
                    <div key={item.id} className="transition-colors">
                      {/* Cabecera del Acordeón con estilo exacto de Figma */}
                      <button
                        onClick={() => toggleAccordion(item.id)}
                        className={`w-full text-left px-5 py-4 flex items-center justify-between gap-4 transition-all cursor-pointer ${
                          isOpen
                            ? 'bg-slate-50/70 dark:bg-slate-900/50'
                            : 'hover:bg-slate-50/40 dark:hover:bg-white/5'
                        }`}
                      >
                        <span
                          className={`text-sm sm:text-[15px] font-semibold leading-snug transition-colors ${
                            isOpen
                              ? 'text-[#1a2b49] dark:text-[#01FADA] font-bold'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {item.question}
                        </span>

                        <span
                          className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 text-base font-bold transition-all ${
                            isOpen
                              ? 'text-slate-600 dark:text-slate-300'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {isOpen ? '−' : '+'}
                        </span>
                      </button>

                      {/* Contenido expandido del Acordeón */}
                      {isOpen && (
                        <div className="px-5 py-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed bg-white dark:bg-[#15102a] border-t border-sky-50 dark:border-[#2a2048]/60">
                          {item.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* 4. SECCIÓN CONTACTO DIRECTO (3 TARJETAS HORIZONTALES) */}
      <div className="mt-10">
        <h2 className="text-lg sm:text-xl font-bold text-[#1a2b49] dark:text-white mb-4">
          Contacto directo
        </h2>

        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1 mb-2">
          Logística · ruta, recolección y muestras
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Tarjeta 1: Llámanos */}
          <div className="bg-white dark:bg-[#15102a] border border-sky-100 dark:border-[#2a2048] rounded-2xl p-6 flex flex-col items-center text-center shadow-xs hover:border-[#6F2BCC]/30 transition-all group">
            <div className="w-12 h-12 rounded-full bg-pink-50 dark:bg-pink-950/30 text-[#e02460] flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
              <svg className="w-6 h-6 rotate-12" fill="currentColor" viewBox="0 0 24 24">
                <path d="M6.62 10.79a15.053 15.053 0 006.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z" />
              </svg>
            </div>

            <h3 className="font-bold text-slate-800 dark:text-white text-sm mb-1">
              Llámanos
            </h3>

            <a
              href={`tel:+57${LOGISTICS_PHONE}`}
              className="text-sm font-bold text-[#0066cc] dark:text-[#01FADA] hover:underline mb-1"
            >
              {LOGISTICS_PHONE_DISPLAY}
            </a>

            <span className="text-xs text-slate-400 dark:text-slate-400">
              Logística · {SUPPORT_HOURS}
            </span>
          </div>

          {/* Tarjeta 2: Escríbenos */}
          <div className="bg-white dark:bg-[#15102a] border border-sky-100 dark:border-[#2a2048] rounded-2xl p-6 flex flex-col items-center text-center shadow-xs hover:border-[#6F2BCC]/30 transition-all group">
            <div className="w-12 h-12 rounded-full bg-sky-50 dark:bg-sky-950/30 text-[#0066cc] dark:text-[#01FADA] flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>

            <h3 className="font-bold text-slate-800 dark:text-white text-sm mb-1">
              Escríbenos
            </h3>

            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="text-sm font-bold text-[#0066cc] dark:text-[#01FADA] hover:underline mb-1 break-all"
            >
              {SUPPORT_EMAIL}
            </a>

            <span className="text-xs text-slate-400 dark:text-slate-400">
              Soporte de logística
            </span>
          </div>

          {/* Tarjeta 3: Chat en vivo (Idéntico a Figma) */}
          <div className="bg-white dark:bg-[#15102a] border border-sky-100 dark:border-[#2a2048] rounded-2xl p-6 flex flex-col items-center text-center shadow-xs hover:border-[#6F2BCC]/30 transition-all group">
            <div className="w-12 h-12 rounded-full bg-purple-50 dark:bg-purple-950/30 text-[#6F2BCC] flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
              <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z" />
              </svg>
            </div>

            <h3 className="font-bold text-slate-800 dark:text-white text-sm mb-1">
              Chat con logística
            </h3>

            <div className="text-sm font-bold text-[#0066cc] dark:text-[#01FADA] mb-1">
              WhatsApp
            </div>

            <span className="text-xs text-slate-500 dark:text-slate-300 mb-1">
              Ruta, recolección y muestras
            </span>
            <span className="text-xs text-slate-400 dark:text-slate-400 mb-4">
              {SUPPORT_HOURS}
            </span>

            <button
              onClick={openLogisticsChat}
              className="w-full py-2.5 px-4 rounded-xl bg-[#c5e1fc] hover:bg-[#b0d5fb] text-[#0b5394] font-bold text-xs sm:text-sm transition-all cursor-pointer shadow-2xs dark:bg-[#6F2BCC]/30 dark:hover:bg-[#6F2BCC]/50 dark:text-[#01FADA] border border-transparent dark:border-[#01FADA]/30"
            >
              Iniciar chat
            </button>
          </div>
        </div>

        {/* Soporte de la plataforma: uso del portal, accesos y errores (canal aparte de logística) */}
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1 mt-6 mb-2">
          Soporte de la plataforma · uso del portal, accesos y errores
        </div>
        <div className="bg-white dark:bg-[#15102a] border border-sky-100 dark:border-[#2a2048] rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-indigo-50 dark:bg-indigo-950/30 text-[#2B017C] dark:text-[#01FADA] flex items-center justify-center shrink-0 text-xl mx-auto sm:mx-0" aria-hidden="true">
            💻
          </div>
          <div className="flex-1 min-w-0 text-center sm:text-left">
            <h3 className="font-bold text-slate-800 dark:text-white text-sm">¿Problemas con el portal?</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Si no puedes entrar, algo no funciona o tienes dudas sobre cómo usar la plataforma.
            </p>
            <div className="mt-2 flex flex-col sm:flex-row sm:flex-wrap gap-x-4 gap-y-1 text-sm font-bold">
              <a href={`mailto:${PLATFORM_EMAIL}`} className="text-[#0066cc] dark:text-[#01FADA] hover:underline break-all">
                {PLATFORM_EMAIL}
              </a>
              <span className="text-[#0066cc] dark:text-[#01FADA]">WhatsApp {PLATFORM_PHONE_DISPLAY}</span>
            </div>
            <p className="text-xs text-slate-400 dark:text-slate-400 mt-1">{SUPPORT_HOURS}</p>
          </div>
          <button
            onClick={openPlatformChat}
            className="w-full sm:w-auto shrink-0 py-2.5 px-5 rounded-xl bg-[#6F2BCC] hover:bg-[#5b20a8] text-white font-bold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            Escribir por WhatsApp
          </button>
        </div>
      </div>

      {/* 5. PIE DE PÁGINA (Idéntico a Figma) */}
      <div className="mt-12 pt-6 border-t border-slate-200/80 dark:border-[#2a2048] flex items-center gap-6 text-xs text-slate-500 dark:text-slate-400">
        <button
          onClick={() => setActiveLegalModal('terms')}
          className="hover:text-[#6F2BCC] dark:hover:text-[#01FADA] transition-colors cursor-pointer"
        >
          Términos y condiciones
        </button>
        <button
          onClick={() => setActiveLegalModal('privacy')}
          className="hover:text-[#6F2BCC] dark:hover:text-[#01FADA] transition-colors cursor-pointer"
        >
          Política de privacidad
        </button>
      </div>

      {/* MODAL 2: TÉRMINOS Y CONDICIONES / POLÍTICA DE PRIVACIDAD */}
      {activeLegalModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#15102a] border border-sky-100 dark:border-[#2a2048] rounded-2xl w-full max-w-lg p-6 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-[#2a2048] mb-4">
              <h3 className="text-base font-bold text-[#2B017C] dark:text-[#01FADA]">
                {activeLegalModal === 'terms'
                  ? 'Términos y Condiciones del Servicio'
                  : 'Política de Privacidad & Tratamiento de Datos'}
              </h3>
              <button
                onClick={() => setActiveLegalModal(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed space-y-3 max-h-80 overflow-y-auto pr-2">
              {activeLegalModal === 'terms' ? (
                <>
                  <p>
                    1. <strong>Finalidad del Portal:</strong> VetLab (On Site Diagnostic) proporciona una plataforma de gestión diagnóstica molecular para médicos veterinarios colegiados.
                  </p>
                  <p>
                    2. <strong>Responsabilidad de Muestras:</strong> La exactitud analítica de los ensayos qPCR depende de la correcta recolección, rotulado y conservación de las muestras según la guía técnica del catálogo.
                  </p>
                  <p>
                    3. <strong>Tiempos de Entrega:</strong> Los tiempos estimados (6 a 48 horas) están sujetos a condiciones logísticas y validación médica patológica.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    1. <strong>Protección de Datos:</strong> VetLab cumple con la normativa de protección de datos personales (Ley 1581 de Colombia y estándares internacionales de salud).
                  </p>
                  <p>
                    2. <strong>Uso de Información Clínica:</strong> Los datos de pacientes, tutores y resultados diagnósticos se almacenan con cifrado de grado clínico y sólo son accesibles por personal autorizado y la clínica remitente.
                  </p>
                  <p>
                    3. <strong>Confidencialidad:</strong> Los resultados moleculares nunca serán compartidos con terceros sin previa autorización expresa del médico veterinario titular.
                  </p>
                </>
              )}
            </div>

            <div className="mt-5 pt-3 border-t border-slate-200 dark:border-[#2a2048] flex justify-end">
              <button
                onClick={() => setActiveLegalModal(null)}
                className="px-4 py-2 rounded-xl bg-[#6F2BCC] text-white font-bold text-xs hover:bg-[#5b20a8] transition-colors cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
