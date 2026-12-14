# NakijkAssistent: AI-nakijktool voor docenten Nederlands

Meesterproef O&O "AI in het onderwijs" (Helen Parkhurst), Sven Deijkers & Aarif Bah Traoure.
Opdrachtgever: Marc Vinke.

De docent uploadt de toets, de rubric en het werk van leerlingen (getypt of handgeschreven).
De AI doet per criterium een onderbouwd voorstel met letterlijke citaten. **De docent beslist** en stelt zelf het cijfer vast.

> **Status: fase 1 (eerste versie).** Het complete frame werkt, met een *demomodel* in plaats van echte AI.
> Gemini en Claude zijn al ingebouwd, maar werken pas als er een API-sleutel is (zie onder).

## Starten op je eigen laptop

De tool draait helemaal op je eigen laptop. We raden **Ubuntu via WSL** aan (Linux binnen Windows).
Windows 11 blokkeert met *Slim app-beheer* namelijk vaak onderdelen van Python
("Dit bestand is geblokkeerd door een beleid voor toepassingsbeheer"). In WSL heb je daar geen last van,
en Slim app-beheer kan voor de rest van je laptop gewoon aan blijven.

### Eenmalig: WSL en Ubuntu installeren (± 15 minuten)

1. Klik met rechts op Start → **Terminal (Admin)** en voer uit: `wsl --install`. Herstart je laptop.
2. Open **Ubuntu** via het Startmenu en kies een gebruikersnaam en wachtwoord.
   Opent Ubuntu niet, of staat het niet in het Startmenu? Voer dan in PowerShell `wsl --install -d Ubuntu` uit.
3. Installeer Python en Node.js in Ubuntu (één regel tegelijk; bij `sudo` vraagt Ubuntu je wachtwoord):
   ```bash
   sudo apt update && sudo apt install -y python3-venv python3-pip git
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt install -y nodejs
   ```

Je zit in Ubuntu als je regel eindigt op `$`, bijvoorbeeld `svend@LAPTOP:~$`. Zie je `PS C:\...>`, dan zit je in PowerShell.

### Eenmalig: de tool installeren

Haal de code op (of kopieer hem uit een Windows-map, zie *Problemen oplossen*):

```bash
git clone https://github.com/SvennieboyDev/AI_In_Het_Onderwijs.git ~/nakijkassistent
```

Backend:

```bash
cd ~/nakijkassistent/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Frontend:

```bash
cd ~/nakijkassistent/frontend
npm install
```

Meldt npm dat er een nieuwe versie is? Die melding kun je negeren.

### Nieuwe versie ophalen

```bash
cd ~/nakijkassistent
git pull origin main
```

### Elke keer: starten

Je hebt twee Ubuntu-vensters nodig. Beide moeten open blijven zolang je de tool gebruikt.

**Venster 1, de backend:**
```bash
cd ~/nakijkassistent/backend
source .venv/bin/activate
uvicorn app.main:app --port 8000
```
Klaar als je `Uvicorn running on http://127.0.0.1:8000` ziet.

**Venster 2, de frontend:**
```bash
cd ~/nakijkassistent/frontend
npm run dev
```

Open daarna in je gewone browser **http://localhost:5173**. Klik op *Voorbeeldtoets laden* om alles te verkennen.
Rechtsboven moet een groen bolletje met "Demomodel" staan. Staat er "Backend niet bereikbaar", kijk dan of venster 1 nog draait.
Stoppen doe je met **Ctrl+C** in beide vensters.

### Problemen oplossen

- **Plakken werkt niet / je ziet `^[[200~`.** Druk op Ctrl+C en plak met de **rechtermuisknop**.
  Nog makkelijker: open de app **Terminal** en kies bovenin bij het pijltje **Ubuntu**. Daar werken Ctrl+Shift+C en Ctrl+Shift+V.
- **Code uit een Windows-map kopiëren in plaats van `git clone`.** Kopieer zonder de mappen `.venv` en `node_modules`;
  die werken in Linux niet en maken het kopiëren heel traag:
  ```bash
  mkdir ~/nakijkassistent
  tar -C /mnt/c/Users/JOUWNAAM/pad/naar/de/map --exclude=.venv --exclude=node_modules -cf - . | tar -xf - -C ~/nakijkassistent
  ```
- **`python3 -m venv` geeft een fout over `ensurepip`.** Voer `sudo apt install -y python3-venv` uit en probeer opnieuw.
- **Geen nieuwe `$`-regel en geen foutmelding?** Dan is het commando gewoon gelukt; Linux meldt succes meestal niet.

### Zonder WSL, direct in Windows

Werkt alleen als Slim app-beheer niets blokkeert. Gebruik de **Opdrachtprompt** (`cmd`), niet PowerShell:
`.venv\Scripts\activate.bat` zet de omgeving in PowerShell niet echt aan (gebruik daar `.venv\Scripts\Activate.ps1`).
Gebruik `python -m venv .venv`, `.venv\Scripts\activate.bat`, `python -m pip install -r requirements.txt` en `python -m uvicorn app.main:app --port 8000`.
De frontend gaat hetzelfde als hierboven. Je hebt [Python](https://www.python.org/downloads/) en [Node.js](https://nodejs.org/) (LTS) nodig.

## Claude koppelen (echte AI)

Zonder koppeling werkt de tool met een *demomodel*: dat leest geen handschrift en beoordeelt niet echt.

**Let op:** een Claude-abonnement (Pro) geeft geen toegang tot de API. De API is een apart account waarbij je per gebruik betaalt.

1. **API-sleutel maken.** Log in op de Claude Console (platform.claude.com) met je Claude-account. Voeg bij *Billing* wat tegoed toe (een paar euro is genoeg om te testen) en maak bij *API keys* een sleutel aan. Kopieer hem meteen; je ziet hem maar één keer.
2. **Sleutel in de backend zetten.** Stop de backend (Ctrl+C) en typ:
   ```bash
   cd ~/nakijkassistent/backend
   cp .env.voorbeeld .env
   nano .env
   ```
   Zet je sleutel achter `ANTHROPIC_API_KEY=` (plakken met de rechtermuisknop). Opslaan: Ctrl+O en Enter. Afsluiten: Ctrl+X.
3. **Backend opnieuw starten** (`uvicorn app.main:app --port 8000`).
4. **In de tool:** ga naar *Instellingen → AI-modellen*, klik op *Claude gebruiken voor lezen en beoordelen* en daarna op *Verbinding testen*.

Het model staat in `CLAUDE_MODEL` (standaard `claude-sonnet-5-5`). De sleutel staat alleen in de backend en komt nooit in de browser of op GitHub (`.env` staat in `.gitignore`).
Leerlingnamen gaan nooit mee: de AI krijgt alleen codes, en namen in de tekst worden `[NAAM]`.

Gemini werkt op dezelfde manier met `GEMINI_API_KEY`. **Let op (AVG):** bij de gratis versie van de Gemini-API mag Google ingestuurde inhoud gebruiken om producten te verbeteren.

## Testen

```bash
cd ~/nakijkassistent/backend && source .venv/bin/activate && python -m pytest   # 34 tests
cd ~/nakijkassistent/frontend && npm test                                       # 12 tests
```

## Hoe het in elkaar zit

```
frontend/  React + TypeScript + Vite   alle schermen; gegevens lokaal in de browser (IndexedDB)
backend/   Python + FastAPI            bestanden verwerken, AI aanroepen, voorstellen controleren
           app/modellen/               de uitwisselbare AI-modellen
docs/      beslissingenlog, testopzet voor docenten, testverslagen
```

**Nakijkstroom:** toets opzetten → werk uploaden → (handschrift) transcriptie controleren → AI-voorstel → docent controleert per criterium → docent stelt cijfer vast → feedback exporteren.

**Privacy:** de backend slaat niets op. Namen staan alleen in de koppeltabel in de browser van de docent. Naar de AI gaan alleen leerlingcodes. Namen die toch in de tekst staan worden `[NAAM]`; e-mail, telefoon, postcode en adres worden er in de backend uitgefilterd. Het naamvak op scans wordt zwart gemaakt voordat de scan wordt opgeslagen.

### Een nieuw model inpluggen (bijv. TrOCR of een beter model)

Elk model is één klasse in `backend/app/modellen/`. Voor een multimodaal taalmodel volstaat `_vraag()`:

```python
class NieuwModel(Taalmodel):
    id = "nieuw"; naam = "Nieuw model"; omschrijving = "..."
    def beschikbaar(self): return True, None
    async def _vraag(self, prompt, afbeeldingen=None) -> str: ...  # roep het model aan
```

Een model dat alleen kan lezen (zoals TrOCR) breidt `AIModel` uit, zet `kan_lezen = True` en implementeert `transcribeer()`.
Voeg het daarna toe aan `ALLE_MODELLEN` in `modellen/__init__.py`. Verder hoeft er niets te veranderen: het model verschijnt vanzelf bij Instellingen.
