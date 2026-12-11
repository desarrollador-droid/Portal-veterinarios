import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import { getIntakeCodeFromLocation } from './features/intake/services/intakeApi.js';

// El pre-registro de tutores (/registro/<código>) es público y se carga por separado,
// sin el portal ni la sesión, para que abra rápido en el celular.
const intakeCode = getIntakeCodeFromLocation();
const Root = intakeCode !== null
  ? lazy(() => import('./features/intake/pages/PaginaPreRegistroTutor.jsx').then((m) => ({
    default: () => <m.default code={intakeCode} />,
  })))
  : lazy(() => import('./App.jsx'));

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Suspense fallback={null}>
      <Root />
    </Suspense>
  </React.StrictMode>
);
