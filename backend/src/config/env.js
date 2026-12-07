// Carga las variables de entorno desde el único .env de la raíz del proyecto.
// Debe importarse ANTES que cualquier módulo que lea process.env.
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 1) .env de la raíz (oficial)  2) backend/.env (compatibilidad, no sobrescribe)
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
