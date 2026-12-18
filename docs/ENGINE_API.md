# Contrato de API del motor VoiceStudio (subconjunto usado por VozPropia)

Motor fijado en el commit de `ENGINE_VERSION`. Rutas relativas a `engine/VoiceStudio/backend/`.
En VozPropia el navegador llama siempre a **`/engine/<ruta>`** (proxy del servidor), nunca a `:3900`.

## Salud y sistema

| Endpoint | Respuesta / notas |
|---|---|
| `GET /health` | 503 `{status:"starting", label}` mientras arranca; 200 `{status:"ok", device, engine, version}`. El primer `device` puede ser `"unknown"` (se resuelve en segundo plano, caché 60 s). |
| `GET /model/status` | `{loaded, loading, status:"idle"\|"loading"\|"ready", sub_stage, progress, error}`. El modelo se carga de forma perezosa en la primera generación. |
| `POST /setup/warmup` | Carga el modelo en segundo plano (no hace nada si la licencia no está aceptada). |
| `GET /system/info` | `device, gpu_name, vram_total_gb, ram_total_gb, cpu_model, data_dir, outputs_dir, ffmpeg_ok, app_version…` |
| `GET /sysinfo` | Valores en vivo: `gpu_name, gpu_utilization, vram, total_vram, gpu_active, cpu, ram…` |

## Modelos y licencia

- Motor por defecto `omnivoice`, checkpoint **`k2-fsa/OmniVoice`** (2,4 GB, CC-BY-NC, no comercial). Salida mono 24 kHz.
- `GET /models` → `{models:[{repo_id, installed, incomplete, size_on_disk_bytes, license_info, license_acceptance, …}], disk_free_gb}` (caché 10 s).
- `POST /models/install` JSON `{repo_id}` → asíncrono `{status:"install_started"|"already_running"}`; 429 si falló hace poco.
- `GET /models/install/status` → `{jobs:[{repo_id, state:"downloading"|"cancelling"|"failed", …progreso}]}`. Al terminar, el job desaparece: confirmar con `GET /models` → `installed:true`.
- **Licencia** (bloquea `/generate` con 403 `{"detail":{"code":"model_licence_required", models:[{repo_id, license, fingerprint}]}}`):
  - `GET /models/licenses/acceptance/{repo_id}` → `{required, accepted, state, fingerprint, license}`.
  - `GET /models/licenses/details/{repo_id}` → `{info, acceptance, history}`.
  - `POST /models/licenses/accept` JSON `{repo_id, fingerprint, accepted:true}`; 409 `terms_changed` si el fingerprint está obsoleto.

## Perfiles de voz

Registro: `id` (8 car.), `name`, `ref_text`, `language` (por defecto `"Auto"`), `kind`, `created_at` (epoch), `consent_basis`, `consent_attested_at`, `audio_url` (`/profiles/{id}/audio?v=…`).

| Endpoint | Notas |
|---|---|
| `GET /profiles` | Lista, más recientes primero. |
| `POST /profiles` (multipart) | `name` (oblig.), `ref_audio` (fichero, oblig.), `ref_text`, `language`. Si `ref_text` va vacío **transcribe automáticamente** (hasta ~60 s; si falla guarda `""`). Máx. 128 MB. 415 tipo no válido, 422 sin pista de audio. |
| `PUT /profiles/{id}` (JSON) | `{name?, ref_text?, language?}` |
| `GET /profiles/{id}/audio` | Fichero de referencia. |
| `DELETE /profiles/{id}` | 200 `null` (un id inexistente también da éxito). |
| `POST /profiles/{id}/attestation` | JSON `{basis:"own_voice"\|"speaker_permission"}` |

## Generación

`POST /generate` (multipart): `text` (oblig.), `profile_id`, `language` (`"Spanish"`/`"es"`), `speed` (1.0), `seed`, `num_step` (16), `guidance_scale` (2.0), `denoise` (true), `max_chunk_chars` (800), `effect_preset` (`"broadcast"`).

- Síncrono: devuelve `audio/wav`. Cabeceras: `X-Audio-Id` (id de historial, 8 hex), `X-Audio-Duration`, `X-Gen-Time`, `X-Seed`.
- **Ojo**: un `profile_id` inexistente se ignora en silencio (voz por defecto). Validar antes en cliente.
- Errores: 400 validación, 403 licencia, 503 GPU ocupada/timeout (`Retry-After`), 500 fallo de síntesis.
- Audio posterior: `GET /audio/<id>.wav`, `GET /audio/<id>.mp3` (requiere ffmpeg).

## Historial

- `GET /history` → `[{id, text, language, profile_id, audio_path, duration_seconds, generation_time, seed, starred, created_at}]` (50 recientes + destacados).
- `DELETE /history/{id}`, `PUT /history/{id}/starred` `{starred}`.

## Transcripción

`POST /transcribe` (multipart `audio`, `language?`, `mode:"reference"`) → `{text, language, duration_s}`; 409 si no hay modelo ASR instalado.

## Seguridad / red

- Sin API key en loopback. El navegador **no** debe llamar a `:3900` directamente (CORS + BrowserGuard rechazan orígenes ajenos); el proxy de VozPropia elimina `Origin`/`Referer`/`Sec-Fetch-*`.
- Datos del motor en `%APPDATA%\OmniVoice` (`voices\`, `outputs\`, `omnivoice.db`); caché de modelos en `%LOCALAPPDATA%\OmniVoice\hf_cache`.
