// Back-up: alle gegevens (ook scans) in één bestand, en terugzetten.
// Het bestand bevat namen van leerlingen: bewaar het alleen op een veilige plek.

import type { Staat } from '../types'
import { base64NaarBlob, blobNaarBase64 } from './api'
import { bewaarAfbeelding, bewaarStaat, laadAfbeelding, wisAlles } from './db'

interface Backup {
  soort: 'nakijkassistent-backup'
  versie: 1
  gemaakt: string
  staat: Staat
  afbeeldingen: Record<string, string> // id -> JPEG als base64
}

export async function maakBackup(staat: Staat): Promise<Blob> {
  const afbeeldingen: Record<string, string> = {}
  for (const i of staat.inleveringen) {
    for (const p of i.paginas) {
      if (!p.afbeeldingId) continue
      const blob = await laadAfbeelding(p.afbeeldingId)
      if (blob) afbeeldingen[p.afbeeldingId] = await blobNaarBase64(blob)
    }
  }
  const backup: Backup = { soort: 'nakijkassistent-backup', versie: 1, gemaakt: new Date().toISOString(), staat, afbeeldingen }
  return new Blob([JSON.stringify(backup)], { type: 'application/json' })
}

export async function leesBackup(bestand: File): Promise<Backup> {
  let data: Backup
  try {
    data = JSON.parse(await bestand.text())
  } catch {
    throw new Error('Dit is geen geldig back-upbestand.')
  }
  if (data?.soort !== 'nakijkassistent-backup' || !data.staat?.toetsen) throw new Error('Dit is geen back-up van de NakijkAssistent.')
  return data
}

/** Vervangt alle huidige gegevens door die uit de back-up. */
export async function zetBackupTerug(backup: Backup) {
  await wisAlles()
  for (const [id, base64] of Object.entries(backup.afbeeldingen ?? {})) {
    await bewaarAfbeelding(id, await base64NaarBlob(base64))
  }
  await bewaarStaat(backup.staat) // meteen opslaan, niet pas na de gebruikelijke korte vertraging
  return backup.staat
}
