import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
  ],
  // El .env único vive en la raíz del proyecto (Vite solo expone las variables VITE_*)
  envDir: '..',
  server: {
    port: 5173,
  },
});
