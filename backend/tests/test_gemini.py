"""Tests van de Gemini-koppeling met een nep-API (er wordt niets echt verstuurd)."""

import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app import config
from app.main import app
from app.modellen import gemini as gemini_module

client = TestClient(app)


@pytest.fixture
def nep_gemini(monkeypatch):
    staat = {"status": 200, "tekst": "OK", "fout": None, "verzoeken": []}

    def handler(request: httpx.Request) -> httpx.Response:
        staat["verzoeken"].append((str(request.url), json.loads(request.content)))
        assert request.headers["x-goog-api-key"] == "gm-test"
        if staat["status"] != 200:
            return httpx.Response(staat["status"], json={"error": staat["fout"]})
        delen = [{"text": "eerst nadenken", "thought": True}, {"text": staat["tekst"]}]
        return httpx.Response(200, json={"candidates": [{"content": {"parts": delen}}]})

    echte_client = httpx.AsyncClient
    monkeypatch.setattr(gemini_module.httpx, "AsyncClient", lambda **kw: echte_client(transport=httpx.MockTransport(handler)))
    monkeypatch.setattr(config, "GEMINI_API_KEY", "gm-test")
    return staat


def test_verbinding_en_denkstappen_overslaan(nep_gemini):
    r = client.post("/api/verbinding", json={"model": "gemini"}).json()
    assert r["ok"] and "OK" in r["melding"] and "nadenken" not in r["melding"]
    assert config.GEMINI_MODEL in nep_gemini["verzoeken"][0][0]


@pytest.mark.parametrize(
    ("status", "fout", "verwacht"),
    [
        (400, {"code": 400, "message": "API key not valid. Please pass a valid API key.", "status": "INVALID_ARGUMENT"}, "sleutel"),
        (429, {"code": 429, "message": "Quota exceeded", "status": "RESOURCE_EXHAUSTED"}, "limiet"),
        (404, {"code": 404, "message": "models/x is not found", "status": "NOT_FOUND"}, "bestaat niet"),
    ],
)
def test_foutmeldingen_in_gewone_taal(nep_gemini, status, fout, verwacht):
    nep_gemini.update(status=status, fout=fout)
    r = client.post("/api/verbinding", json={"model": "gemini"}).json()
    assert not r["ok"] and verwacht in r["melding"]
