# VozPropia — Documento de producto (PRD)

> Product Owner: Claude (por encargo de Francisco J. García) · Fecha: 2026-12-18 · Estado: MVP v0.1

## 1. Visión

**Clona una voz con permiso y hazla hablar, en español, en tu propio equipo, sin nube.**

VozPropia es una aplicación de escritorio-web enfocada en **una sola tarea: la clonación de voz**,
construida sobre el motor open source [VoiceStudio](https://github.com/debpalash/VoiceStudio)
(OmniVoice y otros modelos). VoiceStudio es una suite enorme (doblaje, dictado, audiolibros,
llamadas, 50 idiomas de interfaz, ~5.000 ficheros). Para quien solo quiere clonar una voz y
generar locuciones, esa amplitud es ruido. VozPropia es la capa de producto que la hace simple.

## 2. Problema

| Usuario | Dolor |
|---|---|
| Profesional que prepara locuciones (formación, demos, vídeos internos) | Grabar cada cambio de guion cuesta tiempo; los servicios en la nube suben su voz a terceros. |
| Persona que quiere preservar su propia voz o la de un familiar (con permiso) | Las herramientas son técnicas, en inglés y no guían cómo hacer una buena grabación. |
| Equipo que necesita varias voces consistentes | No hay biblioteca ordenada ni registro de quién autorizó cada voz. |

La causa nº 1 de clones malos es **una mala muestra de referencia** (ruido, saturación,
demasiado corta, sin transcripción). Ningún flujo actual lo impide antes de clonar.

## 3. Propuesta de valor

1. **Asistente guiado** de creación de voz: consentimiento → grabación/subida → control de calidad → transcripción → listo.
2. **Control de calidad de la muestra** antes de clonar (duración, nivel, saturación, silencio) con semáforo y consejos concretos.
3. **Consentimiento explícito y trazable** para cada voz (quién, cuándo, relación con el titular).
4. **Estudio de locución**: texto → audio con la voz elegida, descarga WAV, historial.
5. **100 % local**, aprovechando la GPU NVIDIA si existe (fallback a CPU).
6. Interfaz **en español**, mínima y clara.

## 4. Fuera de alcance (MVP)

Doblaje de vídeo, dictado, audiobooks, diseño de voz por descripción, multi-usuario, despliegue en nube,
app móvil. El motor los soporta y pueden ser futuras épicas.

## 5. Historias de usuario y criterios de aceptación

### E1 · Estado del sistema
- **H1.1** Como usuario quiero ver si el motor está en marcha y si usa GPU o CPU.
  - AC: cabecera con indicador (verde/ámbar/rojo), dispositivo (`cuda`/`cpu`) y nombre de GPU.
  - AC: si el motor no responde, pantalla con instrucciones para arrancarlo (`start.ps1`).
- **H1.2** Como usuario quiero instalar el modelo de clonación si falta, sabiendo tamaño y licencia antes.
  - AC: botón "Instalar modelo" solo tras mostrar tamaño + licencia y confirmar; progreso visible.

### E2 · Crear voz (asistente)
- **H2.1 Consentimiento**: debo declarar el titular de la voz, mi relación (soy yo / tengo autorización escrita) y aceptar el uso responsable. Sin esto no se avanza.
- **H2.2 Muestra**: puedo **grabar en el navegador** leyendo un guion en español propuesto, o **subir** un archivo (wav/mp3/m4a/ogg/webm).
- **H2.3 Calidad**: la app analiza la muestra y muestra un semáforo por criterio:
  - duración (ideal 6–20 s; <3 s bloquea; >30 s avisa),
  - nivel medio (RMS) y pico (saturación >0,99 avisa),
  - proporción de silencio,
  con consejos accionables. Un rojo bloquea; ámbar permite continuar.
- **H2.4 Transcripción**: si he leído el guion, se rellena solo; si subí audio, puedo pedir transcripción automática o escribirla.
- **H2.5 Guardar**: nombre, idioma (por defecto español) → la voz aparece en la biblioteca.

### E3 · Biblioteca de voces
- **H3.1** Ver tarjetas con nombre, idioma, fecha, titular y estado de consentimiento; escuchar la muestra.
- **H3.2** Renombrar y borrar (con confirmación).

### E4 · Estudio de locución
- **H4.1** Elegir voz, escribir texto (contador de caracteres, aviso de textos largos), elegir idioma y velocidad.
- **H4.2** Generar, ver progreso/tiempo, escuchar y descargar WAV.
- **H4.3** Plantillas rápidas de texto para probar la voz.

### E4b · Tu voz en cualquier idioma (petición del usuario, 2026-12-18)
- **H4b.1** Clono mi voz grabada en español y genero locuciones en **cualquier idioma soportado por el modelo**
  (OmniVoice: cientos de idiomas), conservando mi timbre.
  - AC: se distinguen *idioma de la muestra* (del perfil) e *idioma de salida* (por generación).
  - AC: el selector de idioma de salida lista **todos** los idiomas del motor activo (`/engines/tts`), con buscador y "frecuentes" arriba.
  - AC: el idioma de salida se envía siempre explícitamente a `/generate`.
- **H4b.2** Escribo el texto en español y la app lo **traduce en local** al idioma de salida (NLLB-200 del motor, sin nube) antes de generarlo.
  - AC: traducción editable antes de generar; nunca se usa un proveedor online.

### E5 · Historial
- **H5.1** Lista de locuciones generadas (texto, voz, fecha, duración) con reproducir/descargar/borrar.

### E6 · Operación
- **H6.1** Un único comando en Windows (`start.ps1`) arranca motor + app y abre el navegador.
- **H6.2** Un comando de instalación (`install.ps1`) prepara todo, detectando GPU (incl. Pascal/GTX 10xx → PyTorch cu126).

## 6. Requisitos no funcionales

- Local-first: ningún dato sale del equipo. Motor ligado a `127.0.0.1`.
- Primera generación ≤ 60 s en GTX 1060 tras carga del modelo; siguientes ≤ 3× tiempo real.
- Accesible: contraste AA, navegación con teclado, etiquetas ARIA en controles de audio.
- Sin dependencias de nube ni analítica.

## 7. Arquitectura

```
Navegador ──► VozPropia server (FastAPI, :7860)
               ├─ sirve la UI (React + Vite, compilada)
               ├─ /api/consents  (registro local de consentimientos, JSON)
               └─ /engine/*  ──proxy──► Motor VoiceStudio (FastAPI, 127.0.0.1:3900)
                                         └─ OmniVoice (PyTorch CUDA / CPU)
```

- El motor es VoiceStudio **sin modificar**, clonado en `engine/VoiceStudio` en un commit fijado.
- VozPropia no copia código de VoiceStudio: lo usa por HTTP.

## 8. Licencias y uso responsable

- VoiceStudio: AGPL-3.0. Los **pesos de OmniVoice son CC-BY-NC (no comercial)**: VozPropia los
  muestra antes de instalarlos y lo indica en el README.
- Clonar solo voces propias o con autorización expresa. El asistente lo exige y lo registra.

## 9. Métricas de éxito (MVP)

- Tiempo desde abrir la app hasta primera locución con voz propia: < 5 min (modelo ya instalado).
- % de muestras que pasan el control de calidad a la primera.
- 0 voces creadas sin registro de consentimiento.

## 10. Plan de entrega

| Sprint | Entregable |
|---|---|
| S0 | Motor instalado y verificado con GPU; contrato de API documentado |
| S1 | Servidor VozPropia + proxy + consentimientos + scripts install/start |
| S2 | UI: estado, asistente de voz, biblioteca, estudio, historial |
| S3 | QA end-to-end (generación real en GPU), revisión de código independiente, README, publicación en GitHub |
