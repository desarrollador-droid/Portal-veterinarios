import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import patientRoutes from './routes/patientRoutes.js';
import qpcrRoutes from './routes/qpcrRoutes.js';
import clinicRoutes from './routes/clinicRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import voiceRoutes from './routes/voiceRoutes.js';
import authRoutes from './routes/authRoutes.js';
import fileRoutes from './routes/fileRoutes.js';
import intakeRoutes from './routes/intakeRoutes.js';
import resultsRoutes from './routes/resultsRoutes.js';
import examDraftRoutes from './routes/examDraftRoutes.js';
import logisticaRoutes from './routes/logisticaRoutes.js';
import { clinicService } from './services/clinicService.js';
import { patientService } from './services/patientService.js';
import { resultNotifyService } from './services/resultNotifyService.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Detrás de un proxy (Render, Railway, etc.) la IP real del cliente llega en X-Forwarded-For.
// Solo se confía en ese encabezado si se indica, para que el límite de envíos no se pueda evadir.
if (process.env.TRUST_PROXY) {
  app.set('trust proxy', /^\d+$/.test(process.env.TRUST_PROXY) ? Number(process.env.TRUST_PROXY) : process.env.TRUST_PROXY);
}

// Orígenes permitidos: el portal en desarrollo (este computador o un celular en la misma red local,
// p. ej. al abrir el QR de pre-registro) y los dominios de producción listados en CORS_ORIGINS.
const extraOrigins = String(process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);
const DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;
app.use(cors({
  origin(origin, callback) {
    // Sin encabezado Origin: peticiones del mismo servidor, curl, etc.
    if (!origin || extraOrigins.includes(origin) || (process.env.NODE_ENV !== 'production' && DEV_ORIGIN.test(origin))) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Endpoint de comprobación
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'VetLab Backend API inicializada' });
});

// Rutas de Pacientes y Dashboard Veterinario
app.use('/api/patients', patientRoutes);

// Rutas de Biología Molecular qPCR y Base de Datos de Patógenos
app.use('/api/qpcr', qpcrRoutes);

// Rutas de Perfiles de Veterinarias y Médicos Independientes
app.use('/api/clinics', clinicRoutes);

// Panel de administración de plataforma (protegido con token de administrador)
app.use('/api/admin', adminRoutes);

// Asistente de voz veterinario (transcripción + extracción estructurada)
app.use('/api/voice', voiceRoutes);

// Autenticación de clientes: recuperación de contraseña con código por correo
app.use('/api/auth', authRoutes);

// Archivos clínicos (hemogramas, historias clínicas, documentos) almacenados en Cloudinary de forma privada
app.use('/api/files', fileRoutes);

// Borradores de solicitudes de examen (para retomarlas desde cualquier computador)
app.use('/api/exam-drafts', examDraftRoutes);

// Resultados qPCR emitidos (Kea RESULTADO_AGENTE) para el portal del veterinario
app.use('/api/results', resultsRoutes);

// Portal de logística: supervisores y mensajeros con su usuario y PIN de la app de mensajeros
app.use('/api/logistica', logisticaRoutes);

// Pre-registro público de tutores desde el QR de cada veterinaria (sin sesión)
app.use('/api/public/intake', intakeRoutes);

app.listen(PORT, () => {
  console.log(`🚀 VetLab Backend corriendo en http://localhost:${PORT}`);
  console.log(`📊 Pacientes API: http://localhost:${PORT}/api/patients`);
  console.log(`📈 Stats API: http://localhost:${PORT}/api/patients/stats`);

  // Sincronización COMPLETA de veterinarias y médicos desde Kea Tools DB: al arrancar y luego
  // cada KEA_FULL_SYNC_MINUTES minutos (30 por defecto), en segundo plano
  clinicService.startFullSyncSchedule(process.env.KEA_FULL_SYNC_MINUTES || 30);

  patientService.syncPatientsWithKea().then((res) => {
    console.log(`[Kea DB] Sincronización inicial de pacientes completada: ${res?.totalLocal} pacientes cargados.`);
  }).catch((err) => {
    console.warn('[Kea DB] Aviso en sincronización inicial de pacientes:', err.message);
  });

  // Aviso por correo cuando se emite un resultado
  resultNotifyService.start();
});
