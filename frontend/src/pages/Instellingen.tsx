import { Download, PlugZap, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Melding, useToast } from '../components/ui'
import { api, type ModelInfo } from '../lib/api'
import { leesBackup, maakBackup, zetBackupTerug } from '../lib/backup'
import { getal, rond } from '../lib/cijfer'
import { STANDAARD_INSTELLINGEN, useStore } from '../lib/store'

const TEKSTGROOTTES: [number, string][] = [
  [100, 'Normaal'],
  [112.5, 'Groot'],
  [125, 'Groter'],
  [137.5, 'Grootst'],
]
const NORM_CER = 0.05 // PvE-eis 3: maximaal 5% verkeerd herkende tekens

export default function Instellingen() {
  const store = useStore()
  const { instellingen, wijzigInstellingen, toetsen, inleveringen, wisAlleGegevens, vervangAlles } = store
  const backupInvoer = useRef<HTMLInputElement>(null)
  const toast = useToast()
  const [modellen, setModellen] = useState<ModelInfo[] | null>(null)
  const [modelFout, setModelFout] = useState<string>()

  useEffect(() => {
    api
      .modellen()
      .then(setModellen)
      .catch((e: Error) => setModelFout(e.message))
  }, [])

  const echte = modellen?.filter((m) => m.id !== 'demo') ?? []
  const [test, setTest] = useState<{ bezig: boolean; ok?: boolean; melding?: string }>({ bezig: false })
  async function testVerbinding() {
    setTest({ bezig: true })
    try {
      const r = await api.verbinding(instellingen.beoordelingsmodel)
      setTest({ bezig: false, ok: r.ok, melding: r.melding })
    } catch (e) {
      setTest({ bezig: false, ok: false, melding: (e as Error).message })
    }
  }

  const c = instellingen.cijfer
  const zetCijfer = (w: Partial<typeof c>) => wijzigInstellingen({ cijfer: { ...c, ...w } })

  // Handschriftmeting: alle bevestigde transcripties met een meting
  const metingen = inleveringen
    .filter((i) => i.transcriptie?.meting)
    .map((i) => ({ i, m: i.transcriptie!.meting!, toets: toetsen.find((t) => t.id === i.toetsId)?.titel ?? '?' }))
  const totaalFouten = metingen.reduce((s, x) => s + x.m.fouten, 0)
  const totaalTekens = metingen.reduce((s, x) => s + x.m.tekens, 0)
  const totaalCER = totaalTekens ? totaalFouten / totaalTekens : null

  const modelKeuze = (taak: 'lezen' | 'beoordelen') => {
    const sleutel = taak === 'lezen' ? 'leesmodel' : 'beoordelingsmodel'
    const opties = modellen?.filter((m) => (taak === 'lezen' ? m.kanLezen : m.kanBeoordelen)) ?? []
    const gekozen = opties.find((m) => m.id === instellingen[sleutel])
    return (
      <label className="veld">
        <span>{taak === 'lezen' ? 'Leesmodel (handschrift overschrijven)' : 'Beoordelingsmodel (rubric en voorstel)'}</span>
        <select value={instellingen[sleutel]} onChange={(e) => wijzigInstellingen({ [sleutel]: e.target.value })} disabled={!modellen}>
          {opties.map((m) => (
            <option key={m.id} value={m.id} disabled={!m.beschikbaar}>
              {m.naam}
              {m.beschikbaar ? '' : ' (niet ingesteld)'}
            </option>
          ))}
        </select>
        {gekozen && <small>{gekozen.omschrijving}</small>}
      </label>
    )
  }

  return (
    <div className="pagina">
      <div className="pagina-kop">
        <h1>Instellingen</h1>
      </div>

      <section className="sectie stapel">
        <h2>Weergave</h2>
        <div className="raster-2">
          <fieldset className="veld" style={{ border: 0, padding: 0, margin: 0 }}>
            <span>Thema</span>
            <div className="keuze">
              {(['systeem', 'licht', 'donker'] as const).map((t) => (
                <label key={t}>
                  <input type="radio" name="thema" checked={instellingen.thema === t} onChange={() => wijzigInstellingen({ thema: t })} />
                  {t === 'systeem' ? 'Zoals apparaat' : t === 'licht' ? 'Licht' : 'Donker'}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="veld" style={{ border: 0, padding: 0, margin: 0 }}>
            <span>Tekstgrootte</span>
            <div className="keuze">
              {TEKSTGROOTTES.map(([waarde, label]) => (
                <label key={waarde}>
                  <input type="radio" name="tekst" checked={instellingen.tekstgrootte === waarde} onChange={() => wijzigInstellingen({ tekstgrootte: waarde })} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </section>

      <section className="sectie stapel">
        <h2>Cijferberekening</h2>
        <div className="raster-3">
          <label className="veld">
            <span>Laagste cijfer</span>
            <input type="number" step={0.1} value={c.minimum} onChange={(e) => zetCijfer({ minimum: Number(e.target.value) })} />
          </label>
          <label className="veld">
            <span>Hoogste cijfer</span>
            <input type="number" step={0.1} value={c.maximum} onChange={(e) => zetCijfer({ maximum: Number(e.target.value) })} />
          </label>
          <label className="veld">
            <span>Decimalen</span>
            <select value={c.decimalen} onChange={(e) => zetCijfer({ decimalen: Number(e.target.value) })}>
              <option value={0}>Geen (7)</option>
              <option value={1}>Eén (7,4)</option>
              <option value={2}>Twee (7,42)</option>
            </select>
          </label>
        </div>
        <p className="zacht klein cijfers">
          Cijfer = {getal(c.minimum)} + {getal(c.maximum - c.minimum)} × behaald / max. Bijvoorbeeld 21 van 30 punten ={' '}
          {getal(rond(c.minimum + (c.maximum - c.minimum) * (21 / 30), c.decimalen), c.decimalen)}.
          {(c.minimum !== STANDAARD_INSTELLINGEN.cijfer.minimum || c.maximum !== STANDAARD_INSTELLINGEN.cijfer.maximum) && (
            <>
              {' '}
              <button className="knop knop-stil knop-klein" onClick={() => zetCijfer(STANDAARD_INSTELLINGEN.cijfer)}>
                Standaard herstellen
              </button>
            </>
          )}
        </p>
      </section>

      <section className="sectie stapel">
        <h2>AI-modellen</h2>
        {modelFout && <Melding soort="fout">{modelFout}</Melding>}
        <div className="raster-2">
          {modelKeuze('lezen')}
          {modelKeuze('beoordelen')}
        </div>
        {echte.filter((m) => m.beschikbaar).length > 0 && instellingen.leesmodel === 'demo' && instellingen.beoordelingsmodel === 'demo' && (
          <Melding soort="goed">
            <div className="rij" style={{ gap: '0.5rem' }}>
              Gekoppeld:
              {echte
                .filter((m) => m.beschikbaar)
                .map((m) => (
                  <button key={m.id} className="knop knop-klein" onClick={() => wijzigInstellingen({ leesmodel: m.id, beoordelingsmodel: m.id })}>
                    {m.naam.replace(/^(Anthropic|Google) /, '')} gebruiken
                  </button>
                ))}
            </div>
          </Melding>
        )}
        {echte.length > 0 && echte.every((m) => !m.beschikbaar) && (
          <Melding>
            Nog geen AI gekoppeld. Zet een API-sleutel van Gemini (gratis te testen) of Claude in <code>backend/.env</code> en herstart de backend. Zie de README.
          </Melding>
        )}
        <div className="rij">
          <button className="knop" onClick={() => void testVerbinding()} disabled={!modellen || test.bezig}>
            <PlugZap size={18} aria-hidden /> {test.bezig ? 'Bezig met testen…' : 'Verbinding testen'}
          </button>
          {test.melding && <span className={`status ${test.ok ? 'status-goed' : 'status-fout'}`}>{test.melding}</span>}
        </div>
        <p className="zacht klein">API-sleutels staan in backend/.env, nooit hier.</p>
      </section>

      <section className="sectie stapel">
        <h2>Handschriftmeting</h2>
        <p className="zacht klein">Leesfouten (CER) van het model, gemeten aan jouw verbeteringen. Eis: maximaal {getal(NORM_CER * 100)}%.</p>
        {metingen.length === 0 ? (
          <p className="zacht">Nog geen metingen.</p>
        ) : (
          <>
            <Melding soort={totaalCER! <= NORM_CER ? 'goed' : 'let-op'}>
              Over {metingen.length} transcriptie(s): <strong className="cijfers">{getal(totaalCER! * 100, 1)}%</strong> verkeerd herkende tekens (
              {totaalFouten} van {totaalTekens}). {totaalCER! <= NORM_CER ? 'Dit voldoet aan de eis.' : 'Dit voldoet nog niet aan de eis.'}
            </Melding>
            <table className="tabel">
              <thead>
                <tr>
                  <th>Toets</th>
                  <th>Leerling</th>
                  <th>Model</th>
                  <th className="rechts">Tekens</th>
                  <th className="rechts">Fouten</th>
                  <th className="rechts">CER</th>
                </tr>
              </thead>
              <tbody>
                {metingen.map(({ i, m, toets }) => (
                  <tr key={i.id}>
                    <td>{toets}</td>
                    <td>{i.leerlingcode}</td>
                    <td>{i.transcriptie!.model}</td>
                    <td className="rechts cijfers">{m.tekens}</td>
                    <td className="rechts cijfers">{m.fouten}</td>
                    <td className="rechts cijfers">{getal(m.cer * 100, 1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>

      <section className="sectie stapel">
        <h2>Gegevens</h2>
        <p className="zacht klein">Alles staat alleen in deze browser. Maak regelmatig een back-up; het bestand bevat namen, dus bewaar het veilig.</p>
        <div className="rij">
          <button
            className="knop"
            onClick={async () => {
              const { versie, toetsen: t, inleveringen: i, leerlingen: l, instellingen: ins } = store
              const blob = await maakBackup({ versie, toetsen: t, inleveringen: i, leerlingen: l, instellingen: ins })
              const url = URL.createObjectURL(blob)
              const a = Object.assign(document.createElement('a'), { href: url, download: `nakijkassistent-backup-${new Date().toISOString().slice(0, 10)}.json` })
              a.click()
              URL.revokeObjectURL(url)
              toast('Back-up gedownload')
            }}
          >
            <Download size={18} aria-hidden /> Back-up maken
          </button>
          <button className="knop" onClick={() => backupInvoer.current?.click()}>
            <Upload size={18} aria-hidden /> Back-up terugzetten
          </button>
          <input
            ref={backupInvoer}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={async (e) => {
              const bestand = e.target.files?.[0]
              e.target.value = ''
              if (!bestand) return
              try {
                const backup = await leesBackup(bestand)
                const n = backup.staat.toetsen.length
                if (!confirm(`De huidige gegevens vervangen door de back-up (${n} toets${n === 1 ? '' : 'en'})?`)) return
                vervangAlles(await zetBackupTerug(backup))
                toast('Back-up teruggezet')
              } catch (fout) {
                toast((fout as Error).message, true)
              }
            }}
          />
          <button
            className="knop knop-gevaar"
            onClick={async () => {
              if (confirm('Alle gegevens van deze computer verwijderen? Dit kan niet ongedaan worden.')) {
                await wisAlleGegevens()
                toast('Alle gegevens zijn verwijderd')
              }
            }}
          >
            Alle gegevens verwijderen
          </button>
        </div>
      </section>
    </div>
  )
}
