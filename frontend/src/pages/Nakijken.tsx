// Scherm 1 van het nakijken: het rubricoverzicht (definitief ontwerp, keuze #34-#36).
// Criteria als rijen, niveaus als kolommen. Het AI-voorstel is omlijnd, de keuze van de docent gevuld.
// Een klik op een vakje opent het criteriumscherm, maar kiest dat niveau nog niet (#36).

import { ArrowLeft, CheckCheck, ChevronLeft, ChevronRight, Lock, RotateCcw, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Melding } from '../components/ui'
import { getal, maxPunten, totaalMax } from '../lib/cijfer'
import { useSneltoetsen } from '../lib/sneltoetsen'
import { useNaam } from '../lib/store'
import { useNakijken } from '../lib/useNakijken'

export default function Nakijken() {
  const { toetsId, inleveringId } = useParams()
  const n = useNakijken(toetsId, inleveringId)
  const naamVan = useNaam()
  const navigeer = useNavigate()
  const [actief, setActief] = useState(0)
  const rijen = useRef<(HTMLButtonElement | null)[]>([])

  useEffect(() => setActief(0), [inleveringId])

  const open = (criteriumId: string) => navigeer(`/toets/${toetsId}/nakijken/${inleveringId}/${criteriumId}`)

  useSneltoetsen({
    j: () => n.naarLeerling(1),
    arrowright: () => n.naarLeerling(1),
    k: () => n.naarLeerling(-1),
    arrowleft: () => n.naarLeerling(-1),
    arrowdown: () => setActief((a) => Math.min(n.criteria.length - 1, a + 1)),
    arrowup: () => setActief((a) => Math.max(0, a - 1)),
    enter: () => n.criteria[actief] && open(n.criteria[actief].id),
    'shift+a': n.neemAllesOver,
    v: n.stelVast,
  })
  useEffect(() => rijen.current[actief]?.focus({ preventScroll: false }), [actief])

  const { toets, inlevering, berekening } = n
  if (!toets || !inlevering || !berekening || !n.status) return <div className="pagina">Dit werk bestaat niet (meer).</div>

  const naam = naamVan(inlevering.leerlingcode)
  const max = totaalMax(toets.criteria)
  const beoordeeld = toets.criteria.length - berekening.open
  const kolommen = Math.max(...toets.criteria.map((c) => c.niveaus.length))
  const labels = toets.criteria[0]?.niveaus.map((x) => x.label) ?? []
  const zelfdeLabels = toets.criteria.every((c) => c.niveaus.length === kolommen && c.niveaus.every((x, i) => x.label === labels[i]))
  const kop = Array.from({ length: kolommen }, (_, i) => (zelfdeLabels ? labels[i] : `Niveau ${i + 1}`))
  const decimalen = n.instellingen.cijfer.decimalen

  return (
    <div className="pagina pagina-breed nakijkpagina">
      <Link to={`/toets/${toets.id}`} className="terug">
        <ArrowLeft size={16} aria-hidden /> {toets.titel}
        {toets.klas && `, ${toets.klas}`}
      </Link>
      <header className="nakijk-kop">
        <div>
          <h1>
            Leerling {inlevering.leerlingcode}
            {naam && <span className="zacht kopnaam"> {naam}</span>}
          </h1>
          <p className="zacht klein">
            {beoordeeld} van {toets.criteria.length} criteria beoordeeld. Klik op een vakje voor de tekst en de onderbouwing.
          </p>
        </div>
        <div className="rij">
          <span className="zacht klein cijfers">
            {n.positie + 1} van {n.reeks.length}
          </span>
          <button className="knop" onClick={() => n.naarLeerling(-1)} disabled={n.positie <= 0} aria-label="Vorige leerling (K)">
            <ChevronLeft size={18} aria-hidden /> Vorige
          </button>
          <button className="knop" onClick={() => n.naarLeerling(1)} disabled={n.positie >= n.reeks.length - 1} aria-label="Volgende leerling (J)">
            Volgende <ChevronRight size={18} aria-hidden />
          </button>
        </div>
      </header>

      {n.status.code === 'transcriptie' && (
        <Melding soort="let-op">
          Controleer eerst de transcriptie. <Link to={`/toets/${toets.id}/transcriptie/${inlevering.id}`}>Naar de transcriptie</Link>
        </Melding>
      )}
      {!inlevering.beoordeling && n.status.code !== 'transcriptie' && (
        <div className="actiebalk">
          <span>Nog geen AI-voorstel. Je kunt ook zelf beoordelen.</span>
          <button className="knop knop-primair" onClick={() => void n.maakVoorstel()} disabled={n.bezig}>
            <Sparkles size={18} aria-hidden /> {n.bezig ? 'AI denkt na…' : 'AI-voorstel maken'}
          </button>
        </div>
      )}
      {n.fout && <Melding soort="fout">{n.fout}</Melding>}
      {inlevering.beoordeling?.model === 'demo' && <Melding soort="let-op">Demomodel: geen echte beoordeling.</Melding>}

      <table className="rubric">
        <thead>
          <tr>
            <th scope="col" className="rubric-criteriumkop">
              Criterium
            </th>
            {kop.map((label, i) => (
              <th key={i} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {toets.criteria.map((c, ci) => {
            const v = n.voorstelVan(c.id)
            const o = inlevering.oordelen[c.id]
            const st = n.statusVan(c)
            const gekozen = o?.besluit ? o.niveauId : null
            const niveaus = [...c.niveaus].sort((a, b) => a.punten - b.punten)
            return (
              <tr key={c.id} className={st.docentMoet ? 'docent-moet' : undefined}>
                <th scope="row">
                  <button
                    ref={(el) => {
                      rijen.current[ci] = el
                    }}
                    className="rubric-criterium"
                    onClick={() => open(c.id)}
                    onFocus={() => setActief(ci)}
                  >
                    <span className="rubric-naam">
                      {c.naam} <span className="zacht">max {getal(maxPunten(c))}</span>
                    </span>
                    <span className={`rubric-status toon-${st.toon}`}>
                      {st.toon === 'goed' ? '✓ ' : st.docentMoet ? '! ' : ''}
                      {st.label}
                    </span>
                  </button>
                </th>
                {Array.from({ length: kolommen }, (_, i) => {
                  const niv = niveaus[i]
                  if (!niv) return <td key={i} />
                  const isGekozen = gekozen === niv.id
                  const isAi = !gekozen && v?.status === 'voorstel' && v.niveauId === niv.id
                  const eigen = isGekozen && o?.punten !== undefined ? o.punten : null
                  return (
                    <td key={niv.id}>
                      <button
                        className={`rubric-cel ${isGekozen ? 'gekozen' : ''} ${isAi ? 'ai' : ''}`}
                        aria-pressed={isGekozen}
                        aria-label={`${c.naam}: ${niv.label}, ${getal(niv.punten)} punten${isAi ? ', AI-voorstel' : ''}${isGekozen ? ', gekozen' : ''}. Openen`}
                        onClick={() => open(c.id)}
                      >
                        <strong className="cijfers">
                          {getal(eigen ?? niv.punten)} {(eigen ?? niv.punten) === 1 ? 'punt' : 'punten'}
                          {isGekozen && ' ✓'}
                        </strong>
                        <span>{niv.omschrijving || niv.label}</span>
                        {isAi && <span className="ai-label">AI-voorstel</span>}
                      </button>
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Totaal</th>
            <td colSpan={kolommen} className="rechts cijfers">
              <strong>
                {getal(berekening.behaald)} / {getal(max)} punten
              </strong>
            </td>
          </tr>
        </tfoot>
      </table>

      <div className="cijferblok">
        <div>
          <span className="cijferblok-cijfer">
            {n.vastgesteld
              ? `Cijfer: ${getal(inlevering.cijfer!, decimalen)}`
              : berekening.open === 0 && berekening.cijfer !== null
                ? `Cijfer: ${getal(berekening.cijfer, decimalen)}`
                : 'Cijfer volgt na alle criteria'}
          </span>
          <span className="zacht klein cijfers">
            {n.vastgesteld ? 'Vastgesteld door docent' : berekening.open === 0 ? berekening.formule : `Formule: ${berekening.formule.replace(/× [\d,.]+ \//, '× (behaald) /')}`}
          </span>
        </div>
        <div className="rij" style={{ marginLeft: 'auto' }}>
          {n.vastgesteld ? (
            <button className="knop" onClick={n.heropen}>
              <RotateCcw size={18} aria-hidden /> Heropenen
            </button>
          ) : (
            <>
              {inlevering.beoordeling && (
                <button className="knop knop-omlijnd" onClick={n.neemAllesOver}>
                  <CheckCheck size={18} aria-hidden /> Alle voorstellen overnemen
                </button>
              )}
              <button className="knop knop-accent" onClick={n.stelVast} disabled={berekening.open > 0 || berekening.cijfer === null}>
                <Lock size={18} aria-hidden /> Cijfer vaststellen
              </button>
            </>
          )}
        </div>
      </div>

      <details className="feedbackblok">
        <summary>Feedback voor de leerling</summary>
        <textarea
          rows={4}
          value={n.feedback}
          disabled={n.vastgesteld}
          placeholder="Feedback voor de leerling"
          aria-label="Feedback voor de leerling"
          onChange={(e) => n.zetFeedback(e.target.value)}
        />
      </details>

      <p className="zacht klein sneltoetsregel">
        <kbd>↑</kbd> <kbd>↓</kbd> criterium, <kbd>Enter</kbd> openen, <kbd>J</kbd> <kbd>K</kbd> leerling, <kbd>Shift A</kbd> alles overnemen, <kbd>V</kbd> vaststellen
      </p>
    </div>
  )
}
