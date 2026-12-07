// Dashboard: een rustige startpagina. Waar was je, wat ligt er nog, en snel verder.

import { ArrowRight, Plus, Upload } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { StatusLabel, useToast } from '../components/ui'
import { getal } from '../lib/cijfer'
import { bepaalStatus, linkNaarInlevering, volgendeWerk, type Status, type StatusCode } from '../lib/nakijken'
import { useNaam, useStore } from '../lib/store'
import { maakVoorbeeld } from '../lib/voorbeeld'
import type { Inlevering, Toets } from '../types'

// Wat de docent te doen heeft, in de volgorde waarin het aandacht vraagt
const TAKEN: { code: StatusCode; enkel: string; meer: string }[] = [
  { code: 'docent', enkel: 'werk waar je zelf een criterium moet beoordelen', meer: 'werken waar je zelf een criterium moet beoordelen' },
  { code: 'controle', enkel: 'AI-voorstel om te controleren', meer: 'AI-voorstellen om te controleren' },
  { code: 'vaststellen', enkel: 'cijfer klaar om vast te stellen', meer: 'cijfers klaar om vast te stellen' },
  { code: 'transcriptie', enkel: 'transcriptie om te controleren', meer: 'transcripties om te controleren' },
  { code: 'beoordelen', enkel: 'werk klaar voor een AI-voorstel', meer: 'werken klaar voor een AI-voorstel' },
]

function begroeting() {
  const uur = new Date().getHours()
  return uur < 6 ? 'Goedenacht' : uur < 12 ? 'Goedemorgen' : uur < 18 ? 'Goedemiddag' : 'Goedenavond'
}

const vandaag = () => new Date().toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' })

function Voortgang({ klaar, totaal }: { klaar: number; totaal: number }) {
  return (
    <div className="voortgang">
      <span className="cijfers">
        {klaar} van {totaal} vastgesteld
      </span>
      <div className="voortgang-balk" aria-hidden>
        <div style={{ width: `${totaal ? (klaar / totaal) * 100 : 0}%` }} />
      </div>
    </div>
  )
}

export default function Dashboard() {
  const { toetsen, inleveringen, leerlingen, voegToetsToe, voegInleveringenToe, zetLeerlingen } = useStore()
  const naamVan = useNaam()
  const navigeer = useNavigate()
  const toast = useToast()

  const werkVan = (t: Toets) => inleveringen.filter((i) => i.toetsId === t.id)
  const metStatus = toetsen.flatMap((t) => werkVan(t).map((i) => ({ toets: t, inlevering: i, status: bepaalStatus(i, t) })))
  const open = metStatus.filter((x) => x.status.code !== 'vastgesteld')

  // Lopende toetsen: met werk dat nog niet is vastgesteld, of nog zonder werk
  const lopend = toetsen
    .filter((t) => werkVan(t).length === 0 || werkVan(t).some((i) => i.cijfer === undefined))
    .sort((a, b) => (b.laatstGeopend ?? b.aangemaaktOp).localeCompare(a.laatstGeopend ?? a.aangemaaktOp))
  const huidig = lopend[0]
  const volgende = huidig ? volgendeWerk(huidig, werkVan(huidig)) : null

  function laadVoorbeeld() {
    const voorbeeld = maakVoorbeeld(leerlingen.map((l) => l.code))
    voegToetsToe(voorbeeld.toets)
    voegInleveringenToe(voorbeeld.inleveringen)
    zetLeerlingen([...leerlingen, ...voorbeeld.leerlingen])
    toast('Voorbeeldtoets geladen')
    navigeer(`/toets/${voorbeeld.toets.id}`)
  }

  const kop = (
    <div className="pagina-kop">
      <div>
        <h1>{begroeting()}</h1>
        <p className="zacht">
          {vandaag().replace(/^./, (c) => c.toUpperCase())}.{' '}
          {toetsen.length === 0
            ? 'Welkom bij de NakijkAssistent.'
            : open.length === 0
              ? 'Alles is nagekeken.'
              : `Er ${open.length === 1 ? 'wacht nog 1 werk' : `wachten nog ${open.length} werken`} op je.`}
        </p>
      </div>
      {toetsen.length > 0 && (
        <Link to="/toets/nieuw" className="knop knop-primair">
          <Plus size={18} aria-hidden /> Nieuwe toets
        </Link>
      )}
    </div>
  )

  // ---------- Eerste keer: uitleg in drie stappen ----------
  if (toetsen.length === 0) {
    return (
      <div className="pagina">
        {kop}
        <section className="welkom">
          <h2>Zo werkt het</h2>
          <ol className="stappen">
            <li>
              <strong>Maak een toets aan</strong>
              <span className="zacht">Met de opdracht en je rubric. De AI zet een geplakte rubric om in criteria; jij controleert ze.</span>
            </li>
            <li>
              <strong>Voeg het werk van je leerlingen toe</strong>
              <span className="zacht">Getypt of handgeschreven: PDF, Word of foto's. Leerlingen krijgen een code, geen naam.</span>
            </li>
            <li>
              <strong>Kijk na</strong>
              <span className="zacht">Per criterium een voorstel met citaten uit het werk. Jij beslist en stelt het cijfer vast.</span>
            </li>
          </ol>
          <div className="rij">
            <Link to="/toets/nieuw" className="knop knop-primair">
              Eerste toets aanmaken
            </Link>
            <button className="knop" onClick={laadVoorbeeld}>
              Voorbeeldtoets verkennen
            </button>
          </div>
        </section>
      </div>
    )
  }

  // ---------- Te doen, opgeteld over alle toetsen ----------
  const taken = TAKEN.map((taak) => {
    const lijst = open.filter((x) => x.status.code === taak.code)
    const eerste = lijst[0]
    const aantalToetsen = new Set(lijst.map((x) => x.toets.id)).size
    // Voor een AI-voorstel ga je naar de toets (daar staat de knop voor alle werken tegelijk)
    const link = eerste ? (taak.code === 'beoordelen' ? `/toets/${eerste.toets.id}` : linkNaarInlevering(eerste.toets, eerste.inlevering)) : ''
    return { ...taak, aantal: lijst.length, aantalToetsen, link, status: eerste?.status }
  }).filter((t) => t.aantal > 0)

  return (
    <div className="pagina">
      {kop}

      <div className="dashboard">
        {/* ---------- Verder waar je was ---------- */}
        <section aria-labelledby="verder-kop" className="verder">
          <h2 id="verder-kop" className="sectiekop">
            Verder waar je was
          </h2>
          {huidig ? (
            <VerderBlok toets={huidig} werk={werkVan(huidig)} volgende={volgende} naamVan={naamVan} />
          ) : (
            <p className="zacht">Er staat geen toets meer open. Maak een nieuwe toets aan als je verder wilt.</p>
          )}
        </section>

        {/* ---------- Te doen ---------- */}
        <section aria-labelledby="taken-kop">
          <h2 id="taken-kop" className="sectiekop">
            Te doen
          </h2>
          {taken.length === 0 ? (
            <p className="zacht">Niets te doen. Alles is nagekeken.</p>
          ) : (
            <ul className="takenlijst">
              {taken.map((t) => (
                <li key={t.code}>
                  <Link to={t.link}>
                    <span className="taak-aantal cijfers">{t.aantal}</span>
                    <span>
                      {t.aantal === 1 ? t.enkel : t.meer}
                      {t.aantalToetsen > 1 && <span className="zacht klein"> in {t.aantalToetsen} toetsen</span>}
                    </span>
                    {t.status && <StatusStip status={t.status} />}
                    <ArrowRight size={16} aria-hidden className="taak-pijl" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* ---------- Lopende toetsen ---------- */}
      {lopend.length > 1 && (
        <section className="sectie">
          <div className="rij" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <h2 className="sectiekop">Andere lopende toetsen</h2>
            <Link to="/toetsen" className="klein">
              Alle toetsen
            </Link>
          </div>
          <div>
            {lopend.slice(1, 6).map((t) => {
              const werk = werkVan(t)
              return (
                <Link key={t.id} to={`/toets/${t.id}`} className="toetsrij">
                  <div>
                    <h3>{t.titel}</h3>
                    <p className="zacht klein">{[t.klas, t.vak].filter(Boolean).join(', ')}</p>
                  </div>
                  <span />
                  <Voortgang klaar={werk.filter((i) => i.cijfer !== undefined).length} totaal={werk.length} />
                </Link>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}

function StatusStip({ status }: { status: Status }) {
  return <span className={`status status-${status.toon} taak-stip`} aria-hidden />
}

function VerderBlok({
  toets,
  werk,
  volgende,
  naamVan,
}: {
  toets: Toets
  werk: Inlevering[]
  volgende: ReturnType<typeof volgendeWerk>
  naamVan: (code: string) => string | null
}) {
  const klaar = werk.filter((i) => i.cijfer !== undefined).length
  const cijfers = werk.filter((i) => i.cijfer !== undefined).map((i) => i.cijfer!)
  const gemiddelde = cijfers.length ? cijfers.reduce((a, b) => a + b, 0) / cijfers.length : null

  return (
    <div className="verder-blok">
      <div>
        <h3 className="verder-titel">{toets.titel}</h3>
        <p className="zacht klein">
          {[toets.klas, toets.vak, `${werk.length} ${werk.length === 1 ? 'leerling' : 'leerlingen'}`].filter(Boolean).join(', ')}
          {gemiddelde !== null && `. Gemiddeld cijfer tot nu toe: ${getal(gemiddelde, 1)}`}
        </p>
      </div>
      <Voortgang klaar={klaar} totaal={werk.length} />
      {werk.length === 0 ? (
        <>
          <p>Er is nog geen werk toegevoegd aan deze toets.</p>
          <div className="rij">
            <Link to={`/toets/${toets.id}?uploaden`} className="knop knop-primair">
              <Upload size={18} aria-hidden /> Werk toevoegen
            </Link>
          </div>
        </>
      ) : volgende ? (
        <>
          <p>
            Volgende: <strong>{volgende.inlevering.leerlingcode}</strong>
            {naamVan(volgende.inlevering.leerlingcode) && <span className="zacht"> {naamVan(volgende.inlevering.leerlingcode)}</span>},{' '}
            <StatusLabel status={volgende.status} />
          </p>
          <div className="rij">
            <Link
              to={volgende.status.code === 'beoordelen' ? `/toets/${toets.id}` : linkNaarInlevering(toets, volgende.inlevering)}
              className="knop knop-primair"
            >
              {volgende.status.code === 'transcriptie' ? 'Verder met transcripties' : volgende.status.code === 'beoordelen' ? 'AI-voorstellen maken' : 'Verder nakijken'}
            </Link>
            <Link to={`/toets/${toets.id}`} className="knop knop-stil">
              Toets openen
            </Link>
          </div>
        </>
      ) : null}
    </div>
  )
}
