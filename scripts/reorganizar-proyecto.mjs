// Reorganiza el encarpetado del Portal de Veterinarios (se ejecuta UNA vez, desde la raíz del proyecto):
//
//   node scripts/reorganizar-proyecto.mjs --dry    -> solo muestra lo que haría
//   node scripts/reorganizar-proyecto.mjs          -> lo aplica
//
// Qué hace:
//   1. Mueve archivos con `git mv` (conserva el historial) y reescribe todos los imports relativos.
//   2. Unifica los .env en UNO solo en la raíz (backend y Vite lo leen desde ahí).
//   3. Deja una sola copia de qpcrKnowledgeBase.js en /shared (estaba duplicada en frontend y backend).
//   4. Saca los caches generados (clínicas/pacientes) de src/ a backend/data/ y los quita de git.
//   5. Borra las imágenes locales SOLO si las 3 URLs de Cloudinary responden 200.
//   6. Quita .gitkeep sobrantes y actualiza .gitignore.
//
// Es reversible mientras no hagas commit:  git reset --hard && git clean -fd
import { execFileSync } from 'node:child_process';
import {
  existsSync, readFileSync, writeFileSync, mkdirSync, renameSync, rmSync, readdirSync, statSync,
} from 'node:fs';
import { dirname, join, relative, resolve, sep, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const DRY = process.argv.includes('--dry');
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const P = (...s) => join(ROOT, ...s);
const rel = (abs) => relative(ROOT, abs).split(sep).join('/');
const log = (...a) => console.log(...a);
const hash = (f) => createHash('sha1').update(readFileSync(f)).digest('hex');

// ¿Es un repositorio git?
let GIT = false;
try { execFileSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: ROOT, stdio: 'pipe' }); GIT = true; } catch { /* sin git */ }
const git = (...args) => execFileSync('git', args, { cwd: ROOT, stdio: 'pipe' }).toString();
const isTracked = (f) => { if (!GIT) return false; try { return git('ls-files', '--', rel(f)).trim() !== ''; } catch { return false; } };

function ensureDir(d) { if (!DRY) mkdirSync(d, { recursive: true }); }
function moveFile(from, to) {
  if (!existsSync(from)) return false;
  if (existsSync(to)) { log(`  = ya existe ${rel(to)}, se omite`); return false; }
  log(`  mv  ${rel(from)}  ->  ${rel(to)}`);
  if (DRY) return true;
  mkdirSync(dirname(to), { recursive: true });
  if (isTracked(from)) git('mv', rel(from), rel(to)); else renameSync(from, to);
  return true;
}
function removeFile(f, why = '') {
  if (!existsSync(f)) return;
  log(`  rm  ${rel(f)} ${why}`);
  if (DRY) return;
  if (isTracked(f)) git('rm', '-f', '-q', '--', rel(f)); else rmSync(f, { force: true });
}
function untrack(f) {
  if (isTracked(f)) { log(`  git rm --cached ${rel(f)}`); if (!DRY) git('rm', '--cached', '-q', '-r', '--', rel(f)); }
}

// ---------------------------------------------------------------------------------------------
// 0. Plan de movimientos (archivos con imports que hay que reescribir)
// ---------------------------------------------------------------------------------------------
const FE = 'frontend/src';
const COMP = `${FE}/features/dashboard/components`;
const grupos = {
  layout:   ['BarraLateralAdmin', 'TarjetasEstadisticas'],
  pacientes:['ModalRegistroPaciente', 'ModalEditarPaciente', 'ModalFichaPaciente', 'ModalNuevaConsulta', 'PestanaDocumentosPaciente', 'TablaPacientes', 'VistaEvolucionTemporal'],
  ordenes:  ['ModalSolicitudExamen', 'ModuloNuevoExamen', 'FormularioOrdenClinica', 'FormularioOrdenMicrobiota', 'SeguimientoEnvio', 'VistaSeguimientoOrdenes', 'VistaResultados'],
  catalogo: ['VistaCatalogoClinico', 'VistaCatalogoQpcr'],
  clinica:  ['VistaPerfilClinica', 'VistaGestionClinicaUnificada', 'VistaPermisosEquipo'],
  soporte:  ['VistaSoporte'],
};
/** @type {Map<string,string>} ruta antigua -> ruta nueva (relativas a la raíz) */
const MOVES = new Map();
for (const [carpeta, nombres] of Object.entries(grupos)) {
  for (const n of nombres) MOVES.set(`${COMP}/${n}.jsx`, `${COMP}/${carpeta}/${n}.jsx`);
}
// UI global y recursos compartidos (según la guía: shared/{components,contexts,styles,utils})
MOVES.set(`${COMP}/SelectorTema.jsx`, `${FE}/shared/components/SelectorTema.jsx`);
MOVES.set(`${COMP}/ModalEstetico.jsx`, `${FE}/shared/components/ModalEstetico.jsx`);
MOVES.set(`${FE}/context/ContextoTema.jsx`, `${FE}/shared/contexts/ContextoTema.jsx`);
MOVES.set(`${FE}/index.css`, `${FE}/shared/styles/index.css`);
MOVES.set(`${FE}/shared/cloudinary.js`, `${FE}/shared/utils/cloudinary.js`);
// Base de conocimiento qPCR: una sola copia en /shared (frontend y backend la importan)
const KB_BACK = 'backend/src/models/qpcrKnowledgeBase.js';
const KB_FRONT = `${FE}/features/dashboard/data/qpcrKnowledgeBase.js`;
const KB_NEW = 'shared/qpcrKnowledgeBase.js';
MOVES.set(KB_BACK, KB_NEW);
MOVES.set(KB_FRONT, KB_NEW); // la copia del frontend se elimina (se comprueba que sea idéntica)

const absMoves = new Map([...MOVES].map(([a, b]) => [P(a), P(b)]));

// ---------------------------------------------------------------------------------------------
// 1. Análisis de imports ANTES de mover nada
// ---------------------------------------------------------------------------------------------
function listFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === 'dist' || n === '.git') continue;
    const f = join(dir, n);
    statSync(f).isDirectory() ? listFiles(f, out) : out.push(f);
  }
  return out;
}
const CODE = /\.(m?js|jsx)$/;
const SPEC = /(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{1,2}\/[^'"\n]+)\2/g;
const EXTS = ['', '.js', '.jsx', '.mjs', '.json', '.css', '/index.js', '/index.jsx'];
const resolveSpec = (fromFile, spec) => {
  const base = resolve(dirname(fromFile), spec);
  for (const e of EXTS) { const c = base + e; if (existsSync(c) && statSync(c).isFile()) return c; }
  return null;
};

const sourceFiles = [
  ...listFiles(P('frontend/src')), ...listFiles(P('backend/src')), ...listFiles(P('scripts')),
  ...listFiles(P('shared')), P('frontend/vite.config.js'),
].filter((f) => existsSync(f) && CODE.test(f));

const analisis = []; // {file, imports:[{spec, oldTarget}]}
for (const f of sourceFiles) {
  const txt = readFileSync(f, 'utf8');
  const imports = [];
  for (const m of txt.matchAll(SPEC)) {
    const t = resolveSpec(f, m[3]);
    if (t) imports.push({ spec: m[3], oldTarget: t });
  }
  analisis.push({ file: f, imports });
}

// ---------------------------------------------------------------------------------------------
// 2. Mover archivos
// ---------------------------------------------------------------------------------------------
log('\n[1/7] Moviendo archivos…');
// Copia duplicada del frontend: solo se elimina si es idéntica a la del backend
if (existsSync(P(KB_FRONT)) && existsSync(P(KB_BACK))) {
  if (hash(P(KB_FRONT)) !== hash(P(KB_BACK))) {
    console.error(`✗ ${KB_FRONT} y ${KB_BACK} NO son idénticos. Unifícalos a mano y vuelve a ejecutar.`);
    process.exit(1);
  }
  removeFile(P(KB_FRONT), '(duplicado idéntico)');
}
for (const [from, to] of absMoves) {
  if (rel(from) === KB_FRONT) continue;
  moveFile(from, to);
}
const newPathOf = (oldAbs) => absMoves.get(oldAbs) ?? oldAbs;
// /shared necesita su propio package.json para que Node lo trate como ES Module
if (!existsSync(P('shared/package.json'))) {
  log('  + shared/package.json ({"type":"module"})');
  if (!DRY) { mkdirSync(P('shared'), { recursive: true }); writeFileSync(P('shared/package.json'), JSON.stringify({ name: '@vetlab/shared', private: true, type: 'module', version: '1.0.0' }, null, 2) + '\n'); }
}

// ---------------------------------------------------------------------------------------------
// 3. Reescribir imports relativos
// ---------------------------------------------------------------------------------------------
log('\n[2/7] Reescribiendo imports relativos…');
let cambiados = 0;
for (const { file, imports } of analisis) {
  if (rel(file) === KB_FRONT) continue;
  const nuevoArchivo = newPathOf(file);
  if (!DRY && !existsSync(nuevoArchivo)) continue;
  const origen = DRY ? file : nuevoArchivo;
  let txt = readFileSync(origen, 'utf8');
  const original = txt;
  for (const { spec, oldTarget } of imports) {
    const nuevoTarget = newPathOf(oldTarget);
    let nuevoSpec = relative(dirname(nuevoArchivo), nuevoTarget).split(sep).join('/');
    if (!nuevoSpec.startsWith('.')) nuevoSpec = './' + nuevoSpec;
    // conservar el estilo original de extensión
    const extTarget = extname(nuevoTarget);
    if (!extname(spec) && nuevoSpec.endsWith(extTarget)) nuevoSpec = nuevoSpec.slice(0, -extTarget.length);
    if (nuevoSpec !== spec) {
      txt = txt.split(`'${spec}'`).join(`'${nuevoSpec}'`).split(`"${spec}"`).join(`"${nuevoSpec}"`);
    }
  }
  if (txt !== original) {
    cambiados++;
    if (!DRY) writeFileSync(nuevoArchivo, txt);
  }
}
log(`  ${cambiados} archivo(s) con imports actualizados`);

// ---------------------------------------------------------------------------------------------
// 4. Un solo .env en la raíz
// ---------------------------------------------------------------------------------------------
log('\n[3/7] Unificando .env…');
const parseEnv = (f) => {
  const map = new Map();
  if (!existsSync(f)) return map;
  for (const l of readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/);
    if (m) map.set(m[1], m[2]);
  }
  return map;
};
const rootEnv = P('.env'); const backEnv = P('backend/.env');
if (existsSync(backEnv)) {
  if (!existsSync(rootEnv)) {
    log('  backend/.env -> .env (raíz)');
    if (!DRY) renameSync(backEnv, rootEnv);
  } else if (hash(rootEnv) === hash(backEnv)) {
    log('  .env (raíz) y backend/.env son idénticos: se elimina backend/.env');
    if (!DRY) rmSync(backEnv);
  } else {
    const a = parseEnv(rootEnv); const b = parseEnv(backEnv);
    const conflictos = [...b].filter(([k, v]) => a.has(k) && a.get(k) !== v).map(([k]) => k);
    const soloBackend = [...b].filter(([k]) => !a.has(k));
    log(`  Se fusionan: ${soloBackend.length} variable(s) solo estaban en backend/.env.`);
    if (conflictos.length) log(`  ⚠ Variables con valores distintos (se conserva el de backend/.env, que es el que usaba el servidor): ${conflictos.join(', ')}`);
    if (!DRY) {
      writeFileSync(P('.env.backup'), readFileSync(rootEnv)); // copia de seguridad (ignorada por git)
      let out = readFileSync(rootEnv, 'utf8').replace(/\s*$/, '\n');
      for (const k of conflictos) out = out.replace(new RegExp(`^\\s*${k}\\s*=.*$`, 'm'), `${k}=${b.get(k)}`);
      if (soloBackend.length) out += '\n# --- Variables que estaban en backend/.env ---\n' + soloBackend.map(([k, v]) => `${k}=${v}`).join('\n') + '\n';
      writeFileSync(rootEnv, out);
      rmSync(backEnv);
      log('  Copia de seguridad del .env anterior: .env.backup (puedes borrarla cuando verifiques).');
    }
  }
}
if (existsSync(P('.env.example')) && existsSync(P('backend/.env.example'))) removeFile(P('backend/.env.example'), '(ahora hay un único .env.example en la raíz)');
for (const f of ['.env', 'backend/.env']) { if (isTracked(P(f))) { log(`  ⚠ ${f} estaba en git: se quita del índice. Rota esas credenciales: siguen en el historial.`); untrack(P(f)); } }

// Código que carga el .env
const envJs = P('backend/src/config/env.js');
if (!existsSync(envJs)) {
  log('  + backend/src/config/env.js (carga el .env de la raíz)');
  if (!DRY) {
    mkdirSync(dirname(envJs), { recursive: true });
    writeFileSync(envJs, `// Carga las variables de entorno desde el único .env de la raíz del proyecto.
// Debe importarse ANTES que cualquier módulo que lea process.env.
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 1) .env de la raíz (oficial)  2) backend/.env (compatibilidad, no sobrescribe)
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
`);
  }
}
function editar(file, reemplazos) {
  if (!existsSync(file)) return;
  let t = readFileSync(file, 'utf8'); const o = t;
  for (const [a, b] of reemplazos) { if (t.includes(a)) t = t.replace(a, b); }
  if (t !== o) { log(`  ~ ${rel(file)}`); if (!DRY) writeFileSync(file, t); }
}
editar(P('backend/src/server.js'), [
  ["import express from 'express';", "import './config/env.js'; // debe ser el primer import: carga el .env de la raíz\nimport express from 'express';"],
  ["import dotenv from 'dotenv';\n", ''],
  ['dotenv.config();\n\n', ''], ['dotenv.config();\n', ''],
]);
editar(P('backend/src/services/keaService.js'), [
  ["import dotenv from 'dotenv';\n", "import '../config/env.js';\n"],
  ['dotenv.config();\n\n', ''], ['dotenv.config();\n', ''],
]);
editar(P('frontend/vite.config.js'), [
  ["  server: {\n    port: 5173,", "  // El .env único vive en la raíz del proyecto (Vite solo expone las variables VITE_*)\n  envDir: '..',\n  server: {\n    port: 5173,"],
]);

// ---------------------------------------------------------------------------------------------
// 5. Caches generados fuera de src/ y fuera de git
// ---------------------------------------------------------------------------------------------
log('\n[4/7] Sacando los caches generados de src/…');
for (const n of ['clinics_cache.json', 'patients_cache.json']) {
  const from = P('backend/src/data', n); const to = P('backend/data', n);
  if (existsSync(from)) {
    log(`  mv  ${rel(from)} -> ${rel(to)}  (queda fuera de git)`);
    if (!DRY) { untrack(from); mkdirSync(dirname(to), { recursive: true }); if (!existsSync(to)) renameSync(from, to); else rmSync(from); }
  }
}
editar(P('backend/src/services/clinicService.js'), [["path.resolve(__dirname, '../data')", "path.resolve(__dirname, '../../data')"]]);
editar(P('backend/src/models/patientModel.js'), [["path.resolve(__dirname, '../data')", "path.resolve(__dirname, '../../data')"]]);
if (!DRY && existsSync(P('backend/src/data')) && readdirSync(P('backend/src/data')).length === 0) rmSync(P('backend/src/data'), { recursive: true });
for (const d of ['frontend/dist']) if (existsSync(P(d))) untrack(P(d));

// ---------------------------------------------------------------------------------------------
// 6. Imágenes locales -> solo si Cloudinary ya las sirve
// ---------------------------------------------------------------------------------------------
log('\n[5/7] Imágenes locales…');
const imagenes = ['osd-servicio-personalizado', 'osd-gracias-confianza', 'body-condition-score'];
const cloud = process.env.CLOUDINARY_CLOUD_NAME || 'oiaig120';
let todasOk = true;
for (const id of imagenes) {
  try {
    const r = await fetch(`https://res.cloudinary.com/${cloud}/image/upload/${id}`, { method: 'HEAD' });
    log(`  ${r.ok ? '✓' : '✗'} Cloudinary ${id} (HTTP ${r.status})`);
    if (!r.ok) todasOk = false;
  } catch (e) { log(`  ✗ Cloudinary ${id}: ${e.message}`); todasOk = false; }
}
if (todasOk) {
  for (const id of imagenes) for (const d of ['frontend/public', 'frontend/src/assets']) removeFile(P(d, `${id}.png`), '(ya está en Cloudinary)');
} else {
  log('  → NO se borran las imágenes locales. Ejecuta primero: node scripts/subir-imagenes-cloudinary.mjs y vuelve a correr este script.');
}

// ---------------------------------------------------------------------------------------------
// 7. Limpieza: .gitkeep sobrantes, .gitignore y scripts
// ---------------------------------------------------------------------------------------------
log('\n[6/7] Limpieza de .gitkeep y .gitignore…');
for (const f of listFiles(ROOT).filter((f) => basename(f) === '.gitkeep')) {
  if (readdirSync(dirname(f)).length > 1) removeFile(f, '(la carpeta ya tiene archivos)');
}
removeFile(P('backend/.gitignore'), '(el .gitignore de la raíz ya lo cubre)');
const gi = `# Dependencias
node_modules/

# Builds
dist/
dist-ssr/

# Variables de entorno: un único .env en la raíz (NO se sube). Se versiona solo .env.example
.env
.env.*
!.env.example

# Datos generados por el backend (caches con datos de clínicas y pacientes)
backend/data/

# Logs
logs/
*.log
npm-debug.log*

# IDE / SO
.DS_Store
Thumbs.db
.vscode/*
!.vscode/extensions.json
.idea/
`;
if (!existsSync(P('.gitignore')) || readFileSync(P('.gitignore'), 'utf8') !== gi) { log('  ~ .gitignore (raíz) actualizado'); if (!DRY) writeFileSync(P('.gitignore'), gi); }

// el script de subida de imágenes ahora lee el .env de la raíz
editar(P('scripts/subir-imagenes-cloudinary.mjs'), [["resolve(raiz, 'backend/.env')", "resolve(raiz, '.env')"], ['(agrégalos a backend/.env;', '(agrégalos al .env de la raíz;'], ['Requiere en backend/.env', 'Requiere en .env (raíz)']]);

// package.json raíz: atajos
if (existsSync(P('package.json')) && !DRY) {
  const pj = JSON.parse(readFileSync(P('package.json'), 'utf8'));
  pj.scripts = { ...pj.scripts, 'subir:imagenes': 'node scripts/subir-imagenes-cloudinary.mjs' };
  writeFileSync(P('package.json'), JSON.stringify(pj, null, 2) + '\n');
}

log('\n[7/7] Listo' + (DRY ? ' (simulación: no se cambió nada).' : '.'));
if (!DRY) {
  log(`
Siguiente:
  1) npm --prefix frontend run build        (debe compilar sin errores)
  2) npm run dev:backend                    (debe arrancar y leer el .env de la raíz)
  3) git status                             (revisa los movimientos) y haz commit
  4) Si el backend se despliega en otro servicio, debe desplegar el repo completo (usa /shared).`);
}
