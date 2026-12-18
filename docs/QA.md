# Informe de QA — VozPropia v0.1 (2026-12-18)

Equipo de prueba: Windows 10, Intel i5-8400, 16 GB RAM, **NVIDIA GTX 1060 6 GB** (Pascal, sm_61), driver 560.94.
Motor: VoiceStudio `1e88718f` (OmniVoice), PyTorch 2.10.0+cu126.

## Resultados en GPU

| Prueba | Resultado |
|---|---|
| Motor en GPU (`/health`) | `cuda (NVIDIA GeForce GTX 1060 6GB)` |
| Crear voz con transcripción automática (Whisper large-v3-turbo) | 20 s |
| Transcribir muestra de 12 s (incluye carga de Whisper) | 16 s |
| 1.ª locución (incluye carga de OmniVoice) | 43 s para 3,2 s de audio |
| Locuciones siguientes | ~6 s para 3–4 s de audio (RTF ≈ 1,2–1,7) |
| Voz en español → inglés, francés, alemán, japonés | 4/4 generadas; verificadas por transcripción inversa con Whisper (EN/FR/DE casi literales; JA fonéticamente correcto con acento hispano) |
| `scripts/smoke_e2e.py` (crear voz → consentimiento → generar ×2 → historial → limpieza) | OK |
| UI real de punta a punta (navegador): consentimiento → subir muestra → calidad → transcribir → crear → estudio en inglés → historial → mis voces | OK |

## Tests automáticos

- `server/`: 15 tests (consentimientos, proxy con gzip/streaming, protección same-origin: Host, Origin y Sec-Fetch-Site).
- `web/`: `tsc -b` estricto + `oxlint` sin errores ni avisos.

## Revisión de código independiente

Un revisor (subagente sin contexto previo) encontró 2 críticos, 1 alto, 5 medios y 6 bajos. Todos corregidos:

- **C1** voces que nunca podrían generar (clip > 20 s o sin transcripción sin ASR) → guion de 33 palabras, recorte a 15 s por defecto, transcripción obligatoria salvo ASR listo, oferta de instalar Whisper turbo.
- **C2** `install.ps1` fallaba en PowerShell 5.1 → envoltorio para comandos nativos con fallo esperado, BOM UTF-8.
- **H1** el proxy permitía CSRF / DNS-rebinding desde cualquier web → lista de Host permitidos + rechazo de peticiones de otro origen.
- Medios/bajos: el trabajo ya no se pierde si el motor parpadea, el micrófono se libera bien, sin remuestreo con aliasing, límites de subida, auditoría de consentimientos conservada al borrar voces, carreras en sondeos.

Bugs encontrados en pruebas reales (no detectables con el simulador): respuestas gzip corrompidas por el proxy; PyTorch cu128 sin kernels para Pascal; texto engañoso de "sin transcripción" mientras se comprobaba.

## No verificado

- Grabación con micrófono (el navegador de pruebas no tiene micro). Subida de archivos sí.
- Traducción local NLLB contra el motor real: el modelo (2,4 GB, CC-BY-NC) no está instalado; se instala bajo demanda desde el Estudio. Probada solo contra un simulador.
- Firefox / Safari.
- `install.ps1` completo en una máquina limpia (los pasos se ejecutaron por separado en esta).
