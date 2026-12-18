"""Proxy behaviour against a real (fake) upstream on a free port."""

import gzip
import importlib
import json
import socket
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from fastapi.testclient import TestClient

SEEN: dict = {}


class Upstream(BaseHTTPRequestHandler):
    def log_message(self, *a):  # silence
        pass

    def do_GET(self):
        SEEN["headers"] = {k.lower(): v for k, v in self.headers.items()}
        body = json.dumps({"models": [{"repo_id": "k2-fsa/OmniVoice"}]}).encode()
        if "gzip" in self.headers.get("Accept-Encoding", ""):
            body = gzip.compress(body)
            self.send_response(200)
            self.send_header("Content-Encoding", "gzip")
        else:
            self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("X-Audio-Id", "deadbeef")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        SEEN["body"] = self.rfile.read(n)
        SEEN["headers"] = {k.lower(): v for k, v in self.headers.items()}
        self.send_response(201)
        self.send_header("Content-Type", "audio/wav")
        self.end_headers()
        self.wfile.write(b"RIFF....WAVE")


@pytest.fixture()
def client(tmp_path, monkeypatch):
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    srv = HTTPServer(("127.0.0.1", port), Upstream)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    monkeypatch.setenv("VOZPROPIA_ENGINE_URL", f"http://127.0.0.1:{port}")
    monkeypatch.setenv("VOZPROPIA_DATA_DIR", str(tmp_path))
    import vozpropia.app as mod

    mod = importlib.reload(mod)
    with TestClient(mod.app, base_url="http://127.0.0.1:7860") as c:
        yield c
    srv.shutdown()


def test_compressed_response_is_decodable(client):
    r = client.get("/engine/models", headers={"Accept-Encoding": "gzip"})
    assert r.status_code == 200
    assert r.json()["models"][0]["repo_id"] == "k2-fsa/OmniVoice"
    assert r.headers["x-audio-id"] == "deadbeef"


def test_browser_guard_headers_stripped(client):
    client.get(
        "/engine/models",
        headers={
            "Origin": "http://127.0.0.1:7860",
            "Referer": "http://127.0.0.1:7860/",
            "Sec-Fetch-Site": "same-origin",
            "Cookie": "a=b",
        },
    )
    h = SEEN["headers"]
    assert "origin" not in h and "referer" not in h and "cookie" not in h
    assert not any(k.startswith("sec-fetch-") for k in h)


def test_post_body_and_status_forwarded(client):
    r = client.post("/engine/generate", files={"text": (None, "hola")})
    assert r.status_code == 201
    assert r.content.startswith(b"RIFF")
    assert b"hola" in SEEN["body"]

