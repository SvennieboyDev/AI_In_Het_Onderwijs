// Scherm 2 van het nakijken: het criteriumscherm (definitief ontwerp, keuze #32, #33, #35).
// Links het werk (scan, tekst of naast elkaar), rechts de beoordeling van één criterium.
// Citaten werken twee kanten op: klik in de tekst = naar dat criterium; klik op een citaat = passage oplichten.

import { ArrowLeft, Check, Minus, Plus, X } from 'lucide-react'
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { LokaleAfbeelding, Melding } from '../components/ui'
import { getal, maxPunten } from '../lib/cijfer'
import { werkTekst } from '../lib/nakijken'
import { useSneltoetsen } from '../lib/sneltoetsen'
import { useNaam } from '../lib/store'
import { vindCitaat, vindOnzeker } from '../lib/tekst'
import { useNakijken } from '../lib/useNakijken'

type Weergave = 'scan' | 'tekst' | 'beide'
interface Stuk {
  start: number
  eind: number
  soort: 'citaat' | 'onzeker'
  criteriumId?: string
  citaat?: string
}

export default function Criterium() {
  const { toetsId, inleveringId, criteriumId } = useParams()
  const n = useNakijken(toetsId, inleveringId)
  const naamVan = useNaam()
  const navigeer = useNavigate()
  const heeftScans = !!n.inlevering?.paginas.some((p) => p.soort === 'afbeelding' && p.afbeeldingId)
  const [weergave, setWeergave] = useState<Weergave>(heeftScans ? 'beide' : 'tekst')
  const [actiefCitaat, setActiefCitaat] = useState<{ tekst: string; teller: number } | null>(null)

  const { toets, inlevering } = n
  const c = toets?.criteria.find((x) => x.id === criteriumId)
  const index = toets && c ? toets.criteria.indexOf(c) : -1
  const tekst = inlevering ? werkTekst(inlevering) : ''

  useEffect(() => setActiefCitaat(null), [criteriumId])
  useEffect(() => {
    if (actiefCitaat) document.getElementById('citaat-actief')?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [actiefCitaat])

  // Alle citaten (van alle criteria) als stukken in de tekst; onzekere woorden apart (die kunnen ook in een citaat staan)
  const { citaten, onzeker } = useMemo(() => {
    if (!inlevering) return { citaten: [] as Stuk[], onzeker: [] as Stuk[] }
    const lijst: Stuk[] = []
    for (const v of inlevering.beoordeling?.voorstellen ?? []) {
      for (const ct of v.citaten) {
        const pos = vindCitaat(tekst, ct)
        if (pos) lijst.push({ ...pos, soort: 'citaat', criteriumId: v.criteriumId, citaat: ct })
      }
    }
    // Overlap: het citaat van het open criterium gaat voor
    const gekozen: Stuk[] = []
    for (const s of lijst.sort((a, b) => Number(b.criteriumId === criteriumId) - Number(a.criteriumId === criteriumId))) {
      if (!gekozen.some((g) => s.start < g.eind && g.start < s.eind)) gekozen.push(s)
    }
    const onz = (inlevering.transcriptie?.onzeker ?? [])
      .map((o) => vindOnzeker(tekst, o))
      .filter((p): p is { start: number; eind: number } => !!p)
      .map((p) => ({ ...p, soort: 'onzeker' as const }))
      .sort((a, b) => a.start - b.start)
    return { citaten: gekozen.sort((a, b) => a.start - b.start), onzeker: onz }
  }, [inlevering, tekst, criteriumId])

  const ga = (id: string) => navigeer(`/toets/${toetsId}/nakijken/${inleveringId}/${id}`)
  const terug = () => navigeer(`/toets/${toetsId}/nakijken/${inleveringId}`)
  const volgende = toets && index >= 0 ? toets.criteria[index + 1] : undefined
  const vorige = toets && index > 0 ? toets.criteria[index - 1] : undefined

  useSneltoetsen({
    escape: terug,
    arrowright: () => volgende && ga(volgende.id),
    arrowleft: () => vorige && ga(vorige.id),
    a: () => c && n.accepteer(c),
    x: () => c && n.wijsAf(c),
    '+': () => c && n.zetPunten(c, (n.puntenVan(c) ?? -1) + 1),
    '-': () => c && n.zetPunten(c, (n.puntenVan(c) ?? 1) - 1),
    ...Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => [
        String(i + 1),
        () => {
          const niv = c && [...c.niveaus].sort((a, b) => a.punten - b.punten)[i]
          if (c && niv) n.kiesNiveau(c, niv.id)
        },
      ]),
    ),
  })

  if (!toets || !inlevering || !c) return <div className="pagina">Dit criterium bestaat niet (meer).</div>

  const v = n.voorstelVan(c.id)
  const o = inlevering.oordelen[c.id]
  const st = n.statusVan(c)
  const gekozen = o?.besluit ? o.niveauId : null
  const niveaus = [...c.niveaus].sort((a, b) => a.punten - b.punten)
  const punten = n.puntenVan(c)
  const heeftVoorstel = v?.status === 'voorstel' && o?.besluit !== 'afgewezen'
  const naam = naamVan(inlevering.leerlingcode)
  const scans = inlevering.paginas.filter((p) => p.soort === 'afbeelding' && p.afbeeldingId)

  // Tekst opbouwen: gewone tekst met onzekere woorden (stippel), citaten als links in de zin
  const metOnzeker = (van: number, tot: number, sleutel: string): ReactNode[] => {
    const uit: ReactNode[] = []
    let pos = van
    onzeker
      .filter((o) => o.start >= van && o.eind <= tot)
      .forEach((o, i) => {
        uit.push(<Fragment key={`${sleutel}t${i}`}>{tekst.slice(pos, o.start)}</Fragment>)
        uit.push(
          <span key={`${sleutel}o${i}`} className="onzeker-woord" title="Onzeker gelezen">
            {tekst.slice(o.start, o.eind)}
          </span>,
        )
        pos = o.eind
      })
    uit.push(<Fragment key={`${sleutel}r`}>{tekst.slice(pos, tot)}</Fragment>)
    return uit
  }
  const werk: ReactNode[] = []
  let vanaf = 0
  citaten.forEach((s, i) => {
    werk.push(...metOnzeker(vanaf, s.start, `v${i}`))
    const vanDit = s.criteriumId === c.id
    const actief = vanDit && actiefCitaat?.tekst === s.citaat
    const ander = toets.criteria.find((x) => x.id === s.criteriumId)
    werk.push(
      <a
        key={`c${i}-${actief ? actiefCitaat?.teller : 0}`}
        href="#beoordeling"
        id={actief ? 'citaat-actief' : undefined}
        className={`tekstcitaat ${vanDit ? 'dit' : ''} ${actief ? 'actief' : ''}`}
        title={vanDit ? 'Citaat bij dit criterium' : `Citaat bij ${ander?.naam ?? 'ander criterium'}: openen`}
        onClick={(e) => {
          e.preventDefault()
          if (vanDit) setActiefCitaat((x) => ({ tekst: s.citaat!, teller: (x?.teller ?? 0) + 1 }))
          else ga(s.criteriumId!)
        }}
      >
        {metOnzeker(s.start, s.eind, `c${i}`)}
      </a>,
    )
    vanaf = s.eind
  })
  werk.push(...metOnzeker(vanaf, tekst.length, 'eind'))

  return (
    <div className="pagina pagina-breed nakijkpagina">
      <header className="nakijk-kop">
        <div className="rij" style={{ gap: '1rem' }}>
          <button className="knop" onClick={terug} title="Terug naar de rubric (Esc)">
            <ArrowLeft size={18} aria-hidden /> Rubric
          </button>
          <div>
            <p className="zacht klein">
              Leerling {inlevering.leerlingcode}
              {naam && ` ${naam}`}, {toets.titel}
            </p>
            <h1>{c.naam}</h1>
          </div>
        </div>
        <div className="criteriumtabs" role="tablist" aria-label="Criteria">
          {toets.criteria.map((x) => {
            const xs = n.statusVan(x)
            return (
              <button key={x.id} role="tab" aria-selected={x.id === c.id} onClick={() => ga(x.id)}>
                <span className={`stip toon-${xs.toon}`} aria-hidden />
                {x.naam}
                <span className="sr-only">, {xs.label}</span>
              </button>
            )
          })}
        </div>
      </header>

      {inlevering.beoordeling?.model === 'demo' && <Melding soort="let-op">Demomodel: geen echte beoordeling.</Melding>}

      <div className="criteriumscherm">
        <section aria-label="Leerlingwerk" className="werkkolom">
          <div className="werkbalk">
            {heeftScans ? (
              <div className="segment" role="group" aria-label="Weergave">
                {(
                  [
                    ['scan', 'Scan'],
                    ['tekst', 'Tekst'],
                    ['beide', 'Naast elkaar'],
                  ] as [Weergave, string][]
                ).map(([w, label]) => (
                  <button key={w} aria-pressed={weergave === w} onClick={() => setWeergave(w)}>
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <span />
            )}
            {onzeker.length > 0 && (
              <span className="zacht klein">
                <span className="onzeker-woord">stippel</span> = onzeker gelezen
              </span>
            )}
          </div>
          <div className={`werkvlakken ${weergave}`}>
            {heeftScans && weergave !== 'tekst' && (
              <div className="scanvlak">
                {scans.map((p, i) => (
                  <Fragment key={p.id}>
                    <span className="zacht klein">
                      Scan, pagina {i + 1} van {scans.length}
                    </span>
                    <LokaleAfbeelding id={p.afbeeldingId!} alt={`Scan pagina ${i + 1} van ${inlevering.leerlingcode}`} />
                  </Fragment>
                ))}
              </div>
            )}
            {weergave !== 'scan' && (
              <div className="tekstvlak">
                <div className="tekstvlak-kop klein">
                  <span>
                    <strong>{heeftScans ? 'Herkende tekst' : 'Tekst'}</strong>
                    <span className="zacht">, citaten bij {c.naam} gemarkeerd</span>
                  </span>
                  {heeftScans && (
                    <Link to={`/toets/${toets.id}/transcriptie/${inlevering.id}`} className="klein" style={{ marginLeft: 'auto' }}>
                      Transcriptie aanpassen
                    </Link>
                  )}
                </div>
                <div className="papier">{tekst.trim() ? werk : <span className="zacht">Nog geen tekst.</span>}</div>
              </div>
            )}
          </div>
        </section>

        <aside id="beoordeling" className={`beoordelingsvak ${st.docentMoet && !gekozen ? 'docent-moet' : ''}`} aria-label="Beoordeling">
          <div className="rij" style={{ justifyContent: 'space-between' }}>
            <h2>Beoordeling</h2>
            <span className={`rubric-status toon-${st.toon}`}>
              {st.toon === 'goed' ? '✓ ' : st.docentMoet ? '! ' : ''}
              {st.label}
            </span>
          </div>

          <div className="niveaukeuze" role="radiogroup" aria-label={`Niveau voor ${c.naam}`} style={{ gridTemplateColumns: `repeat(${niveaus.length}, minmax(0, 1fr))` }}>
            {niveaus.map((niv, i) => {
              const isGekozen = gekozen === niv.id
              const isAi = !gekozen && heeftVoorstel && v?.niveauId === niv.id
              return (
                <button
                  key={niv.id}
                  role="radio"
                  aria-checked={isGekozen}
                  disabled={n.vastgesteld}
                  className={`${isGekozen ? 'gekozen' : ''} ${isAi ? 'ai' : ''}`}
                  title={`${niv.omschrijving} (toets ${i + 1})`}
                  onClick={() => n.kiesNiveau(c, niv.id)}
                >
                  {niv.label}
                  <span className="cijfers">{getal(niv.punten)}</span>
                </button>
              )
            })}
          </div>

          {st.docentMoet && !gekozen && (
            <p className="docent-uitleg">
              {o?.besluit === 'afgewezen' ? 'Je hebt het AI-voorstel afgewezen.' : (v?.reden ?? 'De AI kon dit criterium niet beoordelen.')} Kies zelf een niveau.
            </p>
          )}

          {heeftVoorstel && v && (
            <>
              {v.citaten.length > 0 && (
                <div className="stapel" style={{ gap: '0.4rem' }}>
                  <h3 className="vakkop">Citaten</h3>
                  {v.citaten.map((ct) => (
                    <button
                      key={ct}
                      className={`citaatknop ${actiefCitaat?.tekst === ct ? 'actief' : ''}`}
                      disabled={!vindCitaat(tekst, ct)}
                      onClick={() => {
                        if (weergave === 'scan') setWeergave('beide')
                        setActiefCitaat((x) => ({ tekst: ct, teller: (x?.teller ?? 0) + 1 }))
                      }}
                    >
                      “{ct}”
                    </button>
                  ))}
                </div>
              )}
              <div className="stapel" style={{ gap: '0.25rem' }}>
                <h3 className="vakkop">Feedback van de AI</h3>
                <p>{v.argumentatie}</p>
              </div>
              {(v.waaromNietHoger || v.waaromNietLager) && (
                <div className="stapel klein waarom" style={{ gap: '0.4rem' }}>
                  {v.waaromNietHoger && (
                    <p>
                      <strong>Waarom niet hoger?</strong> {v.waaromNietHoger}
                    </p>
                  )}
                  {v.waaromNietLager && (
                    <p>
                      <strong>Waarom niet lager?</strong> {v.waaromNietLager}
                    </p>
                  )}
                </div>
              )}
            </>
          )}

          <div className="puntenstepper">
            <span className="zacht klein">Punten</span>
            <button className="knop-icoon omrand" aria-label="Punt minder (-)" disabled={n.vastgesteld} onClick={() => n.zetPunten(c, (punten ?? 1) - 1)}>
              <Minus size={16} />
            </button>
            <span className="cijfers punten">
              {punten === null ? '–' : getal(punten)} / {getal(maxPunten(c))}
            </span>
            <button className="knop-icoon omrand" aria-label="Punt meer (+)" disabled={n.vastgesteld} onClick={() => n.zetPunten(c, (punten ?? -1) + 1)}>
              <Plus size={16} />
            </button>
          </div>

          {heeftVoorstel && !n.vastgesteld && (
            <div className="rij">
              <button className="knop knop-primair" style={{ flex: 1 }} onClick={() => n.accepteer(c)} disabled={o?.besluit === 'geaccepteerd'}>
                <Check size={18} aria-hidden /> Voorstel accepteren <kbd>A</kbd>
              </button>
              <button className="knop" onClick={() => n.wijsAf(c)}>
                <X size={18} aria-hidden /> Afwijzen
              </button>
            </div>
          )}

          <button className="knop knop-stil volgend" onClick={() => (volgende ? ga(volgende.id) : terug())}>
            {volgende ? `Volgend criterium: ${volgende.naam} →` : 'Terug naar de rubric →'}
          </button>
        </aside>
      </div>
    </div>
  )
}
