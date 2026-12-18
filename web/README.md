# VozPropia · interfaz web

React 19 + TypeScript + Vite. Sin dependencias de UI ni peticiones externas.

```powershell
npm install
npm run dev     # http://localhost:5173 (proxy /engine y /api → 127.0.0.1:7860)
npm run build   # genera web/dist, que sirve el servidor VozPropia
npm run lint
```

- `src/api/` cliente tipado del motor (`/engine/*`) y del registro de consentimientos (`/api/*`).
- `src/lib/` router por hash, estado del motor, análisis/conversión de audio, idiomas.
- `src/features/` páginas: preparación (modelo + licencia), asistente «Nueva voz», Mis voces, Estudio, Historial, Sistema.
- `src/lib/languageCodes.ts` se genera desde `omnivoice/utils/lang_map.py` del motor fijado.
