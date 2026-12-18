"""End-to-end smoke test through the VozPropia server (motor real).

Uso:
    uv run python scripts/smoke_e2e.py ruta/a/referencia.wav [--keep]

Comprueba: salud del motor, modelo instalado y licencia aceptada, creación de
voz (con transcripción automática), consentimiento, generación en español,
historial y limpieza. Sale con código 1 si algo falla.
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

import httpx

BASE = "http://127.0.0.1:7860"
MODEL = "k2-fsa/OmniVoice"


def step(msg: str) -> None:
    print(f"==> {msg}", flush=True)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("reference", type=Path)
    ap.add_argument("--keep", action="store_true", help="no borrar la voz de prueba")
    ap.add_argument("--base", default=BASE)
    args = ap.parse_args()

    c = httpx.Client(base_url=args.base, timeout=httpx.Timeout(30.0, read=600.0))

    step("Salud del motor")
    for _ in range(60):
        r = c.get("/engine/health")
        if r.status_code == 200:
            break
        time.sleep(2)
    r.raise_for_status()
    print("   ", r.json())
    info = c.get("/engine/system/info").json()
    print(f"    device={info.get('device')} gpu={info.get('gpu_name')}")

    step("Modelo y licencia")
    models = {m["repo_id"]: m for m in c.get("/engine/models").json()["models"]}
    if not models.get(MODEL, {}).get("installed"):
        print(f"    FALLO: {MODEL} no instalado")
        return 1
    acc = c.get(f"/engine/models/licenses/acceptance/{MODEL}").json()
    print(f"    licencia: state={acc.get('state')} required={acc.get('required')}")
    if acc.get("required") and not acc.get("accepted"):
        print("    FALLO: licencia no aceptada (acéptala en la app)")
        return 1

    step("Crear voz")
    t0 = time.time()
    with args.reference.open("rb") as fh:
        r = c.post(
            "/engine/profiles",
            data={"name": "smoke-test VozPropia", "language": "Spanish", "ref_text": ""},
            files={"ref_audio": (args.reference.name, fh, "audio/wav")},
        )
    r.raise_for_status()
    prof = r.json()
    pid = prof["id"]
    print(f"    id={pid} ({time.time() - t0:.1f}s) transcripción={prof.get('ref_text')!r}")

    try:
        step("Consentimiento")
        c.post(
            "/api/consents",
            json={
                "profile_id": pid,
                "voice_name": prof["name"],
                "owner_name": "Prueba automática",
                "relationship": "self",
                "authorization_note": "",
                "accepted_terms": True,
            },
        ).raise_for_status()
        c.post(f"/engine/profiles/{pid}/attestation", json={"basis": "own_voice"}).raise_for_status()

        step("Generar (1ª: incluye carga del modelo)")
        for i, text in enumerate(
            [
                "Hola, esta es una prueba de VozPropia generada en local.",
                "Segunda frase para medir la velocidad con el modelo ya cargado.",
            ]
        ):
            t0 = time.time()
            r = c.post(
                "/engine/generate",
                data={"text": text, "profile_id": pid, "language": "Spanish", "speed": "1.0"},
            )
            if r.status_code != 200:
                print(f"    FALLO {r.status_code}: {r.text[:500]}")
                return 1
            wall = time.time() - t0
            aid = r.headers.get("x-audio-id")
            dur = float(r.headers.get("x-audio-duration") or 0)
            print(
                f"    #{i + 1} id={aid} audio={dur:.2f}s gen={r.headers.get('x-gen-time')}s "
                f"total={wall:.1f}s bytes={len(r.content)} RTF={wall / dur if dur else 0:.2f}"
            )
            if not r.content.startswith(b"RIFF"):
                print("    FALLO: la respuesta no es WAV")
                return 1
            out = Path(__file__).resolve().parents[2] / "data" / f"smoke_{i + 1}.wav"
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_bytes(r.content)
            print(f"    guardado en {out}")

        step("Historial")
        hist = c.get("/engine/history").json()
        mine = [h for h in hist if h.get("profile_id") == pid]
        print(f"    {len(mine)} entradas de esta voz")
        if not mine:
            print("    FALLO: no aparece en el historial")
            return 1
        a = c.get(f"/engine/audio/{mine[0]['id']}.wav")
        print(f"    /audio/{mine[0]['id']}.wav -> {a.status_code}, {len(a.content)} bytes")
        if not args.keep:
            for h in mine:
                c.delete(f"/engine/history/{h['id']}")
    finally:
        if not args.keep:
            step("Limpieza")
            c.delete(f"/engine/profiles/{pid}")
            c.delete(f"/api/consents/{pid}")

    print("\nOK: flujo completo correcto")
    return 0


if __name__ == "__main__":
    sys.exit(main())
