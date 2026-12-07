// Servidor local (desarrollo). En Vercel el backend se sirve desde api/index.js con la misma app.
import app, { syncInicialKea } from './app.js';

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`🚀 VetLab Backend corriendo en http://localhost:${PORT}`);
  console.log(`📊 Pacientes API: http://localhost:${PORT}/api/patients`);
  console.log(`📈 Stats API: http://localhost:${PORT}/api/patients/stats`);

  // Sincronización inicial automática desde Kea Tools DB
  syncInicialKea();
});
