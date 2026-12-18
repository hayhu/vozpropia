# VozPropia

**Clona una voz con permiso y hazla hablar. En español, en tu equipo, sin nube.**

VozPropia es un estudio de clonación de voz enfocado y guiado, construido sobre el motor open source
[VoiceStudio](https://github.com/debpalash/VoiceStudio) (modelo OmniVoice). Donde VoiceStudio es una
suite completa (doblaje, dictado, audiolibros…), VozPropia hace una sola cosa y la hace sencilla:

1. **Crear una voz** con un asistente: consentimiento → grabar o subir muestra → control de calidad → transcripción.
2. **Generar locuciones** con esa voz y descargarlas en WAV.
3. **Gestionar** voces e historial, con registro de consentimiento de cada voz.

Todo se ejecuta en local. Si hay GPU NVIDIA se usa (incluidas GTX 10xx/Pascal); si no, CPU.

> Documentación de producto: [docs/PRD.md](docs/PRD.md) · Contrato del motor: [docs/ENGINE_API.md](docs/ENGINE_API.md)

## Requisitos

- Windows 10/11 x64 (el motor también funciona en Linux/macOS, pero los scripts son PowerShell)
- [git](https://git-scm.com), [uv](https://docs.astral.sh/uv/), [Node.js 22+](https://nodejs.org), [ffmpeg](https://www.gyan.dev/ffmpeg/builds/) (recomendado)
- ~15 GB libres (entorno Python + modelo de 2,4 GB)
- Opcional: GPU NVIDIA con 4 GB+ de VRAM

## Instalación

```powershell
git clone https://github.com/hayhu/vozpropia.git
cd vozpropia
.\install.ps1          # añade -Cpu para forzar CPU
```

`install.ps1` clona el motor VoiceStudio en el commit fijado en [`ENGINE_VERSION`](ENGINE_VERSION),
prepara su entorno Python (elige PyTorch CUDA, cu126 en GPUs Pascal, o CPU), instala el servidor y compila la interfaz.

## Uso

```powershell
.\start.ps1            # arranca motor (127.0.0.1:3900) y app (127.0.0.1:7860) y abre el navegador
.\stop.ps1             # para ambos
```

La primera vez la app te pedirá **descargar el modelo OmniVoice (~3 GB)** y **aceptar su licencia**.
Opcionalmente, al crear una voz te ofrecerá la **transcripción automática** (Whisper large-v3-turbo, 1,6 GB, MIT)
y, en el Estudio, el **traductor local** NLLB-200 (2,4 GB, CC-BY-NC) para escribir en español y generar en otro idioma.

### Tu voz en cualquier idioma

Graba tu voz en español una vez; en el Estudio elige cualquiera de los **~650 idiomas** del modelo como
*idioma de salida*. La voz conserva tu timbre (con tu acento). Si no sabes escribir en ese idioma, usa
*"Escribir en español y traducir"*.

### Rendimiento de referencia (GTX 1060 6 GB)

Primera locución ~45 s (carga del modelo); después ~6 s por frase. Detalles en [docs/QA.md](docs/QA.md).

## Arquitectura

```
Navegador ──► VozPropia (FastAPI, :7860)
               ├─ UI React + Vite (web/dist)
               ├─ /api/consents   registro local de consentimientos (data/consents.json)
               └─ /engine/*  ──►  Motor VoiceStudio (FastAPI, 127.0.0.1:3900) ──► OmniVoice (PyTorch)
```

| Carpeta | Contenido |
|---|---|
| `server/` | Servidor VozPropia (proxy al motor, consentimientos, sirve la UI) + tests |
| `web/` | Interfaz React + TypeScript |
| `engine/` | Motor VoiceStudio (no versionado; lo crea `install.ps1`) |
| `data/` | Datos locales de VozPropia: consentimientos, logs (no versionado) |
| `docs/` | PRD y contrato de API |

Los datos del motor (voces, audios generados) están en `%APPDATA%\OmniVoice` y los modelos en `%LOCALAPPDATA%\OmniVoice\hf_cache`.

## Desarrollo

```powershell
# servidor (con el motor ya en marcha)
cd server; uv run vozpropia
uv run pytest

# UI con recarga en caliente (proxy a :7860)
cd web; npm run dev
```

## Licencias y uso responsable

- El código de VozPropia se publica bajo [AGPL-3.0](LICENSE), la misma licencia que el motor VoiceStudio.
- **Los pesos del modelo OmniVoice son CC-BY-NC: solo uso no comercial.** Revisa la licencia de cualquier otro modelo antes de usarlo en trabajos de clientes.
- **Clona solo tu propia voz o voces con autorización expresa de su titular.** VozPropia exige y registra
  ese consentimiento. Está prohibido usarla para suplantación, fraude o cualquier fin ilegal.
- Los audios generados por el motor incluyen marca de agua.
