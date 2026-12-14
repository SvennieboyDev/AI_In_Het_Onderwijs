"""Google Gemini via de REST-API (sleutel uit Google AI Studio).

Let op (AVG): bij de gratis versie van de Gemini-API mag Google ingestuurde inhoud
gebruiken om producten te verbeteren. Gebruik de gratis versie alleen om te testen met
eigen handschrift, en voor echt leerlingwerk een betaald account.
"""

import base64

import httpx

from .. import config
from .basis import ModelFout
from .taalmodel import Taalmodel

class GeminiModel(Taalmodel):
    id = "gemini"
    naam = "Google Gemini"
    omschrijving = "Leest handschrift; volgens ons vooronderzoek sterk. Gratis versie alleen om te testen."

    def beschikbaar(self):
        if not config.GEMINI_API_KEY.strip():
            return False, "Geen GEMINI_API_KEY ingesteld in backend/.env."
        return True, None

    async def _vraag(self, prompt: str, afbeeldingen: list[bytes] | None = None) -> str:
        delen: list[dict] = [{"text": prompt}]
        for afbeelding in afbeeldingen or []:
            delen.append({"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(afbeelding).decode()}})
        body = {
            "contents": [{"role": "user", "parts": delen}],
            "generationConfig": {"temperature": 0, "responseMimeType": "application/json"},
        }
        try:
            async with httpx.AsyncClient(timeout=180) as client:
                antwoord = await client.post(
                    config.GEMINI_URL.format(model=config.GEMINI_MODEL),
                    headers={"x-goog-api-key": config.GEMINI_API_KEY.strip()},
                    json=body,
                )
        except httpx.TimeoutException as fout:
            raise ModelFout("Gemini reageerde niet op tijd. Probeer het opnieuw.") from fout
        except httpx.HTTPError as fout:
            raise ModelFout("Geen verbinding met Gemini. Is er internet?") from fout
        if antwoord.status_code != 200:
            raise ModelFout(_foutmelding(antwoord))
        try:
            delen_antwoord = antwoord.json()["candidates"][0]["content"]["parts"]
        except (KeyError, IndexError) as fout:
            raise ModelFout("Gemini gaf een leeg antwoord (mogelijk geblokkeerd door een veiligheidsfilter).") from fout
        # Denkstappen van het model overslaan; alleen het echte antwoord gebruiken
        tekst = "".join(d.get("text", "") for d in delen_antwoord if not d.get("thought"))
        if not tekst:
            raise ModelFout("Gemini gaf een leeg antwoord.")
        return tekst


def _foutmelding(antwoord: httpx.Response) -> str:
    """Zet een API-fout om in een melding in gewone taal voor de docent."""
    try:
        fout = antwoord.json().get("error", {})
    except ValueError:
        fout = {}
    status, bericht = str(fout.get("status", "")), str(fout.get("message", ""))
    code = antwoord.status_code
    if "API key" in bericht or "API_KEY" in bericht or code == 401:
        return "De API-sleutel van Gemini klopt niet. Controleer GEMINI_API_KEY in backend/.env."
    if code == 429 or status == "RESOURCE_EXHAUSTED":
        return "De limiet van Gemini is bereikt (bij de gratis versie: per minuut of per dag). Wacht even of probeer het morgen opnieuw."
    if code == 404 or status == "NOT_FOUND":
        return f"Het model '{config.GEMINI_MODEL}' bestaat niet (of niet voor deze sleutel). Controleer GEMINI_MODEL in backend/.env."
    if code == 403 or status == "PERMISSION_DENIED":
        return "Deze Gemini-sleutel heeft geen toegang. Maak een nieuwe sleutel in Google AI Studio."
    if code >= 500:
        return "Gemini is even overbelast. Probeer het zo opnieuw."
    return f"Gemini gaf een fout (code {code}): {bericht[:160] or 'onbekend'}"
