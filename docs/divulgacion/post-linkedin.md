# Post de LinkedIn — VozPropia

> Publicado en LinkedIn el 18-12-2026 hacia las 12:00, con `VozPropia_linkedin.mp4` (portada: el logo). Texto tal cual, sin negritas.
> Sin página ni enlace al repositorio (es privado). Cifras comprobadas en docs/QA.md y video/work/bench (18-12-2026).

---

He clonado una voz en español y la he puesto a hablar en inglés, francés y japonés. En mi PC, sin nube y sin suscripciones.

Y el vídeo de este post lo narra una voz generada por la misma aplicación.

Hoy he hecho de product owner con Claude Code: le pedí un producto de clonación de voz a partir de un proyecto open source (VoiceStudio, con el modelo OmniVoice) y le di libertad para diseñarlo, programarlo, probarlo y revisarlo con subagentes. El resultado se llama VozPropia.

🎙️ Qué hace
• Primero registras el permiso: solo tu voz o una voz con autorización expresa.
• Grabas 15 segundos leyendo un texto en español.
• Analiza la muestra al momento (duración, nivel, saturación, silencios) y, si algo falla, te dice cómo arreglarlo.
• Escribes un texto, eliges el idioma y genera la locución con tu timbre. El motor admite 658 idiomas.
• Todo se procesa en tu ordenador: las muestras y los audios no salen de él.

⚙️ Cómo se hizo
• Claude hizo de product manager: requisitos por épicas, un subagente para la interfaz (React + TypeScript), otro para revisar código y seguridad, y él coordinando y probando.
• Un servidor local (FastAPI) sirve la web, guarda los consentimientos y hace de puente con el motor de voz.
• La revisión encontró un fallo serio: cualquier web abierta en el navegador podía usar ese puente (CSRF / DNS rebinding). Arreglado comprobando el Host y el Origin de cada petición, con tests.
• Mi tarjeta es una GTX 1060 de 2016 y el PyTorch actual ya no trae soporte para ella. El instalador detecta la tarjeta y pone la versión compatible.

📊 Medido en mi PC
• Con la GTX 1060: 4,6 s de voz en 6 s.
• Sin tarjeta gráfica, solo con el procesador (i5-8400): la misma frase en unos 49 s. Más lento, pero funciona.
• Cada audio se comprobó volviéndolo a transcribir con Whisper: inglés, francés y alemán salen casi exactos; en japonés se nota el acento español.

🎬 El vídeo
También lo ha hecho Claude: guion, capturas reales de la app, la medición sin GPU, música, efectos y montaje con HyperFrames (vídeo hecho con HTML). La voz del narrador es sintética, diseñada desde cero y clonada con la propia app: no es la de ninguna persona real.

⏱️ La app, 1 h 10 min. El vídeo, casi 1 hora. Yo no he escrito ni una línea de código.

💡 Lo que me llevo
1. Con un buen harness, el LLM no solo programa: toma decisiones de producto, prueba en hardware real y se deja revisar por otros agentes.
2. La revisión independiente importa: el fallo de seguridad no lo vio quien escribió el código.
3. Clonar una voz ya cabe en un ordenador normal. Por eso el consentimiento tiene que estar dentro del producto, no en la letra pequeña.

Proyecto personal y de uso no comercial (los pesos de OmniVoice son CC-BY-NC).

#IA #ClaudeCode #AgentesIA #LLM #ClonaciónDeVoz #TTS #IngenieríaDeSoftware

---

## Comprobación de cifras

| Dato | Fuente |
|---|---|
| 15 s de muestra, análisis de calidad | app (asistente «Nueva voz»), capturas en video/assets/screens |
| 658 idiomas | selector de idioma del Estudio (lista del motor) |
| Fallo CSRF / DNS rebinding arreglado, con tests | docs/QA.md (H1); server/tests (15 tests, protección same-origin) |
| GTX 1060 sin soporte en PyTorch cu128 → cu126 | install.ps1 (GPU pre-Volta) |
| GPU 4,6 s en 6 s; CPU ≈ 49 s | video/work/bench/bench_gpu.json, bench_cpu.json |
| Whisper: en/fr/de casi exactos, ja con acento | docs/QA.md (prueba multilingüe) |
| App 1 h 10 min (08:00–09:11); vídeo ≈ 56 min (10:43–11:39) | horas de la sesión y de los commits |
