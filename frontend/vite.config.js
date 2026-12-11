import os from 'os';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const DEV_PORT = 5173;

/** IP del computador en la red local (Wi-Fi/Ethernet), para que el QR abra desde un celular */
function lanIPv4() {
  const isPrivate = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
  for (const addrs of Object.values(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family === 'IPv4' && !a.internal && isPrivate(a.address)) return a.address;
    }
  }
  return '';
}

// https://vite.dev/config/
export default defineConfig(({ command }) => {
  const lanIp = command === 'serve' ? lanIPv4() : '';
  return {
    plugins: [
      tailwindcss(),
      react(),
    ],
    server: {
      port: DEV_PORT,
      // Escuchar también en la red local: el celular abre el pre-registro del QR por la IP del computador
      host: true,
    },
    define: {
      // Solo en desarrollo: dirección del portal en la red local (en producción queda vacía)
      __DEV_LAN_ORIGIN__: JSON.stringify(lanIp ? `http://${lanIp}:${DEV_PORT}` : ''),
    },
  };
});
