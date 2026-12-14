"""Anthropic Claude via de Messages-API.

Let op: een Claude-abonnement (Pro) geeft geen API-toegang. Voor de API maak je een sleutel aan in de
Claude Console (platform.claude.com) en betaal je per gebruik. Zie de README.
"""

import base64

import httpx

from .. import config
from .basis import ModelFout
from .taalmodel import Taalmodel

def _foutmelding(antwoord: httpx.Response) -> str:
    """Zet een API-fout om in een melding in gewone taal voor de docent."""
    try:
        fout = antwoord.json().get("error", {})
    except ValueError:
        fout = {}
    soort, bericht = fout.get("type", ""), str(fout.get("message", ""))
    code = antwoord.status_code
    if code == 401 or soort == "authentication_error":
        return "De API-sleutel van Claude klopt niet. Controleer ANTHROPIC_API_KEY in backend/.env."
    if code == 403 or soort == "permission_error":
        return "Deze API-sleutel heeft geen toegang tot dit model."
    if "credit" in bericht.lower() or "billing" in bericht.lower():
        return "Er is geen tegoed op het API-account. Voeg tegoed toe in de Claude Console (Billing)."
    if code == 404 or soort == "not_found_error":
        return f"Het model '{config.CLAUDE_MODEL}' bestaat niet. Controleer CLAUDE_MODEL in backend/.env."
    if code == 413:
        return "De afbeelding of tekst is te groot voor Claude. Gebruik een kleinere scan."
    if code == 429 or soort == "rate_limit_error":
        return "Even te veel verzoeken aan Claude. Wacht een minuut en probeer opnieuw."
    if code >= 500 or soort == "overloaded_error":
        return "Claude is even overbelast. Probeer het zo opnieuw."
    return f"Claude gaf een fout (code {code}): {bericht[:160] or 'onbekend'}"


class ClaudeModel(Taalmodel):
    id = "claude"
    naam = "Anthropic Claude"
    omschrijving = "Leest handschrift en beoordeelt onderbouwd. Kost API-tegoed per gebruik."

    def beschikbaar(self):
        if not config.ANTHROPIC_API_KEY.strip():
            return False, "Geen ANTHROPIC_API_KEY ingesteld in backend/.env."
        return True, None

    async def _vraag(self, prompt: str, afbeeldingen: list[bytes] | None = None) -> str:
        inhoud: list[dict] = [
            {
                "type": "image",
                "source": {"type": "base64", "media_type": "image/jpeg", "data": base64.b64encode(a).decode()},
            }
            for a in afbeeldingen or []
        ]
        inhoud.append({"type": "text", "text": prompt})
        body = {
            "model": config.CLAUDE_MODEL,
            "max_tokens": 8192,
            "messages": [{"role": "user", "content": inhoud}],
        }
        headers = {"x-api-key": config.ANTHROPIC_API_KEY.strip(), "anthropic-version": "2023-06-01"}
        try:
            async with httpx.AsyncClient(timeout=180) as client:
                antwoord = await client.post(config.ANTHROPIC_URL, headers=headers, json=body)
        except httpx.TimeoutException as fout:
            raise ModelFout("Claude reageerde niet op tijd. Probeer het opnieuw.") from fout
        except httpx.HTTPError as fout:
            raise ModelFout("Geen verbinding met Claude. Is er internet?") from fout
        if antwoord.status_code != 200:
            raise ModelFout(_foutmelding(antwoord))
        blokken = antwoord.json().get("content", [])
        tekst = "".join(b.get("text", "") for b in blokken if b.get("type") == "text")
        if not tekst:
            raise ModelFout("Claude gaf een leeg antwoord.")
        return tekst
