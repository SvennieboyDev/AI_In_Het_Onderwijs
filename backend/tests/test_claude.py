"""Tests van de Claude-koppeling met een nep-API (er wordt niets echt verstuurd)."""

import base64
import io
import json

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import config
from app.main import app
from app.modellen import claude as claude_module

client = TestClient(app)
TEKST = (
    "Daarom vind ik dat de schooldag later moet beginnen. Ten eerste presteren leerlingen beter als ze uitgeslapen zijn. "
    "Ten tweede zijn er minder ongelukken in het verkeer. Kortom: een later begin is beter voor iedereen op school."
)
CRITERIA = [
    {"id": "inhoud", "naam": "Inhoud", "niveaus": [{"id": "i1", "label": "Matig", "punten": 2}, {"id": "i2", "label": "Goed", "punten": 5}]},
    {"id": "taal", "naam": "Taal", "niveaus": [{"id": "t1", "label": "Matig", "punten": 1}, {"id": "t2", "label": "Goed", "punten": 3}]},
]


def _jpeg() -> str:
    buffer = io.BytesIO()
    Image.new("RGB", (600, 800), "white").save(buffer, format="JPEG")
    return base64.b64encode(buffer.getvalue()).decode()


@pytest.fixture
def nep_claude(monkeypatch):
    """Vervangt de echte API door een functie die verzoeken bewaart en een antwoord geeft."""
    verzoeken = []
    antwoord = {"status": 200, "tekst": "OK", "fout": None}

    def handler(request: httpx.Request) -> httpx.Response:
        verzoeken.append(json.loads(request.content))
        assert request.headers["x-api-key"] == "sk-test"
        assert request.headers["anthropic-version"] == "2023-06-01"
        if antwoord["status"] != 200:
            return httpx.Response(antwoord["status"], json={"type": "error", "error": antwoord["fout"]})
        return httpx.Response(200, json={"content": [{"type": "text", "text": antwoord["tekst"]}]})

    echte_client = httpx.AsyncClient
    monkeypatch.setattr(claude_module.httpx, "AsyncClient", lambda **kw: echte_client(transport=httpx.MockTransport(handler)))
    monkeypatch.setattr(config, "ANTHROPIC_API_KEY", "sk-test")
    return verzoeken, antwoord


def test_claude_beschikbaar_met_sleutel(nep_claude):
    modellen = {m["id"]: m for m in client.get("/api/modellen").json()}
    assert modellen["claude"]["beschikbaar"]


def test_verbinding_testen(nep_claude):
    r = client.post("/api/verbinding", json={"model": "claude"}).json()
    assert r["ok"] and "Verbonden" in r["melding"]


def test_beoordeling_via_claude_met_citaatcontrole(nep_claude):
    verzoeken, antwoord = nep_claude
    antwoord["tekst"] = "```json\n" + json.dumps(
        {
            "criteria": [
                {"criteriumId": "inhoud", "status": "voorstel", "niveauId": "i2", "citaten": ["Ten eerste presteren leerlingen beter"],
                 "argumentatie": "Twee argumenten.", "waaromNietHoger": None, "waaromNietLager": "Er staan twee argumenten.", "zekerheid": "hoog"},
                {"criteriumId": "taal", "status": "voorstel", "niveauId": "t2", "citaten": ["deze zin bestaat niet"], "argumentatie": "x", "zekerheid": "hoog"},
            ],
            "feedback": "Goed gedaan.",
        }
    ) + "\n```"
    r = client.post("/api/beoordeel", json={"model": "claude", "leerlingcode": "L1", "criteria": CRITERIA, "tekst": TEKST, "opdracht": "Schrijf een betoog."}).json()
    inhoud, taal = r["criteria"]
    assert inhoud["status"] == "voorstel" and inhoud["punten"] == 5 and inhoud["waaromNietLager"]
    assert taal["status"] == "docent-moet-beoordelen"  # verzonnen citaat
    prompt = verzoeken[0]["messages"][0]["content"][-1]["text"]
    assert "Schrijf een betoog." in prompt and "L1" in prompt


def test_transcriptie_stuurt_afbeelding_mee(nep_claude):
    verzoeken, antwoord = nep_claude
    antwoord["tekst"] = json.dumps({"leesbaar": True, "tekst": "Ik vind [[huiswerk]] leuk.", "opmerking": None})
    r = client.post("/api/transcribeer", json={"model": "claude", "afbeeldingen": [_jpeg()]}).json()
    assert r["tekst"] == "Ik vind [[huiswerk]] leuk."
    assert verzoeken[0]["messages"][0]["content"][0]["type"] == "image"


def test_rubric_uit_foto(nep_claude):
    verzoeken, antwoord = nep_claude
    antwoord["tekst"] = json.dumps(
        {"criteria": [{"id": "inhoud", "naam": "Inhoud", "omschrijving": "", "niveaus": [{"id": "a", "label": "Goed", "omschrijving": "", "punten": 10}]}], "waarschuwingen": []}
    )
    r = client.post("/api/rubric", json={"model": "claude", "afbeeldingen": [_jpeg()]}).json()
    assert r["criteria"][0]["naam"] == "Inhoud" and r["criteria"][0]["niveaus"][0]["punten"] == 10
    assert verzoeken[0]["messages"][0]["content"][0]["type"] == "image"


@pytest.mark.parametrize(
    ("status", "fout", "verwacht"),
    [
        (401, {"type": "authentication_error", "message": "invalid x-api-key"}, "sleutel"),
        (400, {"type": "invalid_request_error", "message": "Your credit balance is too low"}, "tegoed"),
        (404, {"type": "not_found_error", "message": "model: x"}, "bestaat niet"),
        (529, {"type": "overloaded_error", "message": "Overloaded"}, "overbelast"),
    ],
)
def test_foutmeldingen_in_gewone_taal(nep_claude, status, fout, verwacht):
    _, antwoord = nep_claude
    antwoord.update(status=status, fout=fout)
    r = client.post("/api/verbinding", json={"model": "claude"}).json()
    assert not r["ok"] and verwacht in r["melding"]


def test_rubric_zonder_inhoud_geweigerd():
    r = client.post("/api/rubric", json={"model": "demo"})
    assert r.status_code == 422


def test_demo_kan_geen_rubricfoto_lezen():
    r = client.post("/api/rubric", json={"model": "demo", "afbeeldingen": [_jpeg()]}).json()
    assert r["criteria"] == [] and "demomodel" in r["waarschuwingen"][0].lower()
