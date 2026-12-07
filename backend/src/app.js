import './config/env.js'; // debe ser el primer import: carga el .env de la raíz
import express from 'express';
import cors from 'cors';
import patientRoutes from './routes/patientRoutes.js';
import qpcrRoutes from './routes/qpcrRoutes.js';
import clinicRoutes from './routes/clinicRoutes.js';
import { clinicService } from './services/clinicService.js';
import { patientService } from './services/patientService.js';

// App Express compartida: la usan el servidor local (server.js) y la función de Vercel (api/index.js).
const app = express();

const allowedOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173', process.env.FRONTEND_URL].filter(Boolean);
app.use(cors({ origin: allowedOrigins, credentials: true }));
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

// Sincronización inicial con Kea Tools (clínicas y pacientes). Nunca lanza error.
export const syncInicialKea = () => Promise.allSettled([
  clinicService.syncFromKea().then((res) => {
    console.log(`[Kea DB] Sincronización inicial de clínicas completada: ${res?.clinics?.length} clínicas/médicos y equipo.`);
  }).catch((err) => {
    console.warn('[Kea DB] Aviso en sincronización inicial de clínicas:', err.message);
  }),
  patientService.syncPatientsWithKea().then((res) => {
    console.log(`[Kea DB] Sincronización inicial de pacientes completada: ${res?.totalLocal} pacientes cargados.`);
  }).catch((err) => {
    console.warn('[Kea DB] Aviso en sincronización inicial de pacientes:', err.message);
  }),
]);

export default app;
