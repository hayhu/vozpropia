import importlib

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("VOZPROPIA_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("VOZPROPIA_WEB_DIST", str(tmp_path / "dist"))
    # Nothing listens here: proxy calls must fail cleanly.
    monkeypatch.setenv("VOZPROPIA_ENGINE_URL", "http://127.0.0.1:9")
    import vozpropia.app as mod

    mod = importlib.reload(mod)
    with TestClient(mod.app, base_url="http://127.0.0.1:7860") as c:
        yield c


def _consent(**over):
    body = {
        "profile_id": "p1",
        "voice_name": "Mi voz",
        "owner_name": "Ana",
        "relationship": "self",
        "authorization_note": "",
        "accepted_terms": True,
    }
    body.update(over)
    return body


def test_consent_roundtrip(client):
    assert client.get("/api/consents").json() == []
    r = client.post("/api/consents", json=_consent())
    assert r.status_code == 201
    rec = r.json()
    assert rec["profile_id"] == "p1" and rec["id"] and rec["created_at"]
    assert len(client.get("/api/consents").json()) == 1
    # Re-registering the same profile replaces, not duplicates.
    client.post("/api/consents", json=_consent(owner_name="Ana B."))
    items = client.get("/api/consents").json()
    assert len(items) == 1 and items[0]["owner_name"] == "Ana B."
    assert client.delete("/api/consents/p1").status_code == 204
    assert client.get("/api/consents").json() == []


def test_consent_requires_terms(client):
    assert client.post("/api/consents", json=_consent(accepted_terms=False)).status_code == 400


def test_authorized_requires_note(client):
    r = client.post("/api/consents", json=_consent(relationship="authorized"))
    assert r.status_code == 400
    r = client.post(
        "/api/consents",
        json=_consent(relationship="authorized", authorization_note="Autorización firmada 2026-12-01"),
    )
    assert r.status_code == 201


def test_proxy_reports_engine_down(client):
    r = client.get("/engine/health")
    assert r.status_code == 503
    assert "motor" in r.json()["detail"]


def test_info_engine_unreachable(client):
    assert client.get("/api/info").json()["engine_reachable"] is False


def test_spa_without_build(client):
    assert client.get("/").status_code == 503


def test_spa_serves_index_and_blocks_traversal(client, tmp_path):
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("<html>ok</html>", encoding="utf-8")
    (tmp_path / "secret.txt").write_text("nope", encoding="utf-8")
    assert "ok" in client.get("/voces").text
    assert "nope" not in client.get("/..%2Fsecret.txt").text



# ── Same-origin protection (CSRF / DNS rebinding) ──────────────────────────


def test_foreign_host_rejected(client):
    r = client.get("/api/consents", headers={"Host": "attacker.example:7860"})
    assert r.status_code == 400


def test_localhost_host_allowed(client):
    assert client.get("/api/consents", headers={"Host": "localhost:7860"}).status_code == 200


def test_cross_origin_post_rejected(client):
    r = client.post(
        "/api/consents", json=_consent(), headers={"Origin": "https://evil.example"}
    )
    assert r.status_code == 403
    assert client.get("/api/consents").json() == []


def test_cross_site_fetch_metadata_rejected(client):
    r = client.get("/engine/profiles", headers={"Sec-Fetch-Site": "cross-site"})
    assert r.status_code == 403
    r = client.get("/engine/profiles", headers={"Sec-Fetch-Site": "same-site"})
    assert r.status_code == 403


def test_same_origin_post_allowed(client):
    r = client.post(
        "/api/consents",
        json=_consent(),
        headers={"Origin": "http://127.0.0.1:7860", "Sec-Fetch-Site": "same-origin"},
    )
    assert r.status_code == 201
