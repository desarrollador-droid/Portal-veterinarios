# VetLab · Portal de Veterinarios

Portal para veterinarios y clínicas de On Site Diagnostic (OSD): pacientes, solicitudes de examen (qPCR, clínico, microbiota), resultados y razonamiento clínico. Los datos viven en **Kea Tools** (bases `PACIENTE`, `PERFIL`, `PERFIL_AGENTE`, `AGENTE_FICHA`, etc.).

- **Frontend**: React 19 + Vite + Tailwind 4 + MUI (se despliega en Vercel).
- **Backend**: Node + Express (ES Modules), arquitectura por capas. En Vercel se sirve como función serverless (`api/index.mjs`) en el mismo dominio, bajo `/api/*`.
- **Imágenes**: Cloudinary (cloud `oiaig120`). Imagen que se ve en local → se sube a Cloudinary.

## Estructura

```text
Portal-veterinarios/
├── .env                      # ÚNICO archivo de entorno (no se sube a git)
├── .env.example              # plantilla de todas las variables
├── package.json              # scripts de la raíz
├── vercel.json               # despliegue de frontend + backend en Vercel
├── api/index.mjs             # función de Vercel que sirve el backend Express
├── scripts/                  # utilidades (subir imágenes a Cloudinary, reorganizar)
├── shared/                   # código usado por frontend Y backend
│   └── qpcrKnowledgeBase.js  # base de conocimiento qPCR (única copia)
├── backend/
│   ├── data/                 # caches generados (clínicas, pacientes) — fuera de git
│   └── src/
│       ├── config/           # env.js (carga el .env de la raíz)
│       ├── controllers/      # reciben req y envían res
│       ├── middlewares/
│       ├── models/           # modelos de datos
│       ├── routes/           # endpoints de la API REST
│       ├── services/         # lógica de negocio (keaService, qpcrService, …)
│       ├── utils/
│       ├── app.js            # app Express (la usan server.js y api/index.mjs)
│       └── server.js         # servidor local
└── frontend/
    ├── public/
    ├── index.html
    └── src/
        ├── assets/
        ├── features/
        │   ├── auth/         # components/ pages/ services/
        │   └── dashboard/
        │       ├── components/
        │       │   ├── layout/      # barra lateral, tarjetas
        │       │   ├── pacientes/   # fichas, registro, edición, documentos
        │       │   ├── ordenes/     # solicitudes, formularios, seguimiento, resultados
        │       │   ├── catalogo/    # catálogos clínico y qPCR
        │       │   ├── clinica/     # perfil de clínica, equipo y permisos
        │       │   └── soporte/
        │       ├── data/     # catálogos y datos locales
        │       ├── pages/    # PortalVeterinarios
        │       ├── services/ # clinicApi, patientApi, qpcrApi, …
        │       └── utils/
        ├── shared/
        │   ├── components/   # UI global (SelectorTema, ModalEstetico)
        │   ├── contexts/     # ContextoTema
        │   ├── styles/       # index.css
        │   └── utils/        # cloudinary.js
        ├── App.jsx
        └── main.jsx
```

## Variables de entorno

Un solo `.env` en la raíz. Cópialo desde `.env.example`. El backend lo carga con `backend/src/config/env.js` y Vite con `envDir: '..'` (al navegador solo llegan las variables `VITE_*`). En Vercel y en QA se configuran en el panel de cada proyecto.

En Vercel: todas las variables `KEA_*` del `.env.example` van en el panel del proyecto (las lee el backend), y `VITE_API_URL` se deja vacía para que el frontend llame a `/api` del mismo dominio. En Vercel el backend no guarda caches en disco: cada instancia se sincroniza con Kea al recibir su primera petición.

## Comandos (desde la raíz)

| Comando | Qué hace |
|---|---|
| `npm run dev:frontend` | Frontend en http://localhost:5173 |
| `npm run dev:backend` | Backend en http://localhost:5000 |
| `npm run build` | Compila el frontend |
| `npm run subir:imagenes` | Sube las imágenes locales a Cloudinary |

## Reglas del proyecto

- **Agentes infecciosos**: solo existen los que vienen de Kea. `AGENTE_FICHA` aporta la teoría para el árbol de decisión y el razonamiento clínico; `PERFIL_AGENTE` define los agentes de cada perfil. No hay catálogo local de agentes.
- **Imágenes**: se alojan en Cloudinary y se referencian desde `frontend/src/shared/utils/cloudinary.js`.
- **`/shared`**: si el backend se despliega aparte, debe desplegarse el repositorio completo (no solo `/backend`).
