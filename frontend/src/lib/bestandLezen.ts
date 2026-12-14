// Een bestand (PDF, Word, tekst of foto) omzetten naar tekst en/of afbeeldingen,
// bijvoorbeeld voor de opdracht of de rubric van een toets.

import { api } from './api'
import { verwerkMarkeringen } from './tekst'

export const BESTANDSTYPEN = '.pdf,.docx,.txt,.jpg,.jpeg,.png,.webp,.heic,.heif'

export interface GelezenBestand {
  tekst: string // getypte tekst uit het bestand
  afbeeldingen: string[] // scans of foto's (JPEG als base64)
  waarschuwingen: string[]
}

export async function leesBestand(bestand: File): Promise<GelezenBestand> {
  const r = await api.bestand(bestand)
  return {
    tekst: r.paginas
      .filter((p) => p.soort === 'tekst')
      .map((p) => p.tekst ?? '')
      .join('\n\n')
      .trim(),
    afbeeldingen: r.paginas.filter((p) => p.soort === 'afbeelding' && p.afbeelding).map((p) => p.afbeelding!),
    waarschuwingen: r.waarschuwingen,
  }
}

/** Leest een bestand als tekst; foto's en scans laat het leesmodel overschrijven. */
export async function bestandNaarTekst(bestand: File, leesmodel: string, vak: string): Promise<string> {
  const gelezen = await leesBestand(bestand)
  let tekst = gelezen.tekst
  if (gelezen.afbeeldingen.length) {
    const t = await api.transcribeer({ model: leesmodel, vak, afbeeldingen: gelezen.afbeeldingen })
    if (!t.leesbaar || !t.tekst.trim()) {
      throw new Error(t.opmerking ?? 'De foto of scan kon niet worden gelezen. Kies een leesmodel bij Instellingen, of typ de tekst over.')
    }
    tekst = [tekst, verwerkMarkeringen(t.tekst).tekst].filter(Boolean).join('\n\n')
  }
  if (!tekst.trim()) throw new Error('Er staat geen tekst in dit bestand.')
  return tekst
}
