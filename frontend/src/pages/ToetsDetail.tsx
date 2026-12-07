import { ArrowLeft, Check, Download, FileText, Image, Pencil, Play, Search, Sparkles, Trash2, Upload } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import UploadPaneel from '../components/UploadPaneel'
import { Melding, Menu, StatusLabel, useToast } from '../components/ui'
import { berekenCijfer, getal, maxPunten, puntenVanOordeel, totaalMax } from '../lib/cijfer'
import { bepaalStatus, linkNaarInlevering, maakBeoordeling, maakTranscriptie, VOLGORDE } from '../lib/nakijken'
import { useMarkeerGeopend, useNaam, useStore } from '../lib/store'
import type { Inlevering, Toets } from '../types'

const CODE_PATROON = /^[A-Za-z0-9_-]{1,16}$/
type Filter = 'alles' | 'te-doen' | 'vastgesteld'

function download(naam: string, inhoud: string, type: string) {
  const url = URL.createObjectURL(new Blob(['﻿', inhoud], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: naam })
  a.click()
  URL.revokeObjectURL(url)
}

export default function ToetsDetail() {
  const { toetsId } = useParams()
  const { toetsen, inleveringen, instellingen, leerlingen, wijzigInlevering, verwijderInlevering, verwijderToets } = useStore()
  const naamVan = useNaam()
  const navigeer = useNavigate()
  const toast = useToast()
  const toets = toetsen.find((t) => t.id === toetsId)
  const werk = inleveringen.filter((i) => i.toetsId === toetsId)
  const [zoekParams] = useSearchParams()
  const [uploaden, setUploaden] = useState(werk.length === 0 || zoekParams.has('uploaden'))
  useMarkeerGeopend(toets?.id)
  const [bezig, setBezig] = useState<{ tekst: string; klaar: number; totaal: number } | null>(null)
  const [fouten, setFouten] = useState<string[]>([])
  const [tab, setTab] = useState<'leerlingen' | 'resultaten'>('leerlingen')
  const [filter, setFilter] = useState<Filter>('alles')
  const [zoek, setZoek] = useState('')
  const [bewerkCode, setBewerkCode] = useState<{ id: string; waarde: string } | null>(null)

  if (!toets) return <div className="pagina">Deze toets bestaat niet (meer). <Link to="/toetsen">Naar toetsen</Link></div>

  const metStatus = werk
    .map((i) => ({ i, status: bepaalStatus(i, toets) }))
    .sort((a, b) => VOLGORDE.indexOf(a.status.code) - VOLGORDE.indexOf(b.status.code) || a.i.leerlingcode.localeCompare(b.i.leerlingcode, 'nl', { numeric: true }))
  const teLezen = metStatus.filter((x) => x.status.code === 'transcriptie' && !x.i.transcriptie)
  const teBeoordelen = metStatus.filter((x) => x.status.code === 'beoordelen')
  const vastgesteld = metStatus.filter((x) => x.status.code === 'vastgesteld')
  const eerstVolgende = metStatus.find((x) => x.status.code !== 'vastgesteld')
  const cijfers = vastgesteld.map((x) => x.i.cijfer!)
  const gemiddelde = cijfers.length ? cijfers.reduce((a, b) => a + b, 0) / cijfers.length : null
  const voldoende = cijfers.filter((c) => c >= 5.5).length

  const zichtbaar = metStatus.filter(({ i, status }) => {
    if (filter === 'te-doen' && status.code === 'vastgesteld') return false
    if (filter === 'vastgesteld' && status.code !== 'vastgesteld') return false
    const q = zoek.trim().toLowerCase()
    return !q || i.leerlingcode.toLowerCase().includes(q) || (naamVan(i.leerlingcode) ?? '').toLowerCase().includes(q)
  })

  async function voorAlle(lijst: Inlevering[], tekst: string, actie: (i: Inlevering) => Promise<Partial<Inlevering>>) {
    const nieuweFouten: string[] = []
    setBezig({ tekst, klaar: 0, totaal: lijst.length })
    for (const [n, i] of lijst.entries()) {
      try {
        wijzigInlevering(i.id, await actie(i))
      } catch (e) {
        nieuweFouten.push(`${i.leerlingcode}: ${(e as Error).message}`)
        if ((e as Error).message.includes('niet bereikbaar')) break
      }
      setBezig({ tekst, klaar: n + 1, totaal: lijst.length })
    }
    setBezig(null)
    setFouten(nieuweFouten)
    if (!nieuweFouten.length) toast(`${tekst}: klaar`)
  }

  const leesAlles = () =>
    voorAlle(teLezen.map((x) => x.i), 'Handschrift lezen', async (i) => ({ transcriptie: await maakTranscriptie(i, instellingen, toets.vak) }))
  const beoordeelAlles = () =>
    voorAlle(teBeoordelen.map((x) => x.i), 'AI-voorstellen maken', (i) => maakBeoordeling(i, toets, leerlingen, instellingen))

  function bewaarCode() {
    if (!bewerkCode) return
    const code = bewerkCode.waarde.trim()
    if (!CODE_PATROON.test(code)) return toast('Gebruik letters en cijfers, zonder spaties. Geen naam.', true)
    if (werk.some((i) => i.leerlingcode === code && i.id !== bewerkCode.id)) return toast(`Code ${code} bestaat al in deze toets.`, true)
    wijzigInlevering(bewerkCode.id, { leerlingcode: code })
    setBewerkCode(null)
  }

  function exporteerCijfers() {
    const regels = [['Leerlingcode', 'Naam', 'Cijfer', 'Behaald', 'Maximum', 'Status', 'Feedback'].join(';')]
    for (const { i, status } of metStatus) {
      const b = berekenCijfer(toets!.criteria, i, instellingen.cijfer)
      const velden = [i.leerlingcode, naamVan(i.leerlingcode) ?? '', i.cijfer !== undefined ? getal(i.cijfer, instellingen.cijfer.decimalen) : '', getal(b.behaald), getal(b.max), status.label, i.feedback]
      regels.push(velden.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'))
    }
    download(`${toets!.titel} - cijfers.csv`, regels.join('\r\n'), 'text/csv;charset=utf-8')
  }

  function exporteerFeedback() {
    const blokken = vastgesteld.map(
      ({ i }) => `${i.leerlingcode}${naamVan(i.leerlingcode) ? ` (${naamVan(i.leerlingcode)})` : ''}\nCijfer: ${getal(i.cijfer!, instellingen.cijfer.decimalen)}\n\n${i.feedback}`,
    )
    if (!blokken.length) return toast('Nog geen vastgestelde cijfers.', true)
    download(`${toets!.titel} - feedback.txt`, blokken.join('\n\n----------\n\n'), 'text/plain;charset=utf-8')
  }

  return (
    <div className="pagina">
      <Link to="/toetsen" className="terug">
        <ArrowLeft size={16} aria-hidden /> Toetsen
      </Link>
      <div className="pagina-kop">
        <div>
          <h1>{toets.titel}</h1>
          <p className="zacht">{[toets.klas, toets.vak, `${getal(totaalMax(toets.criteria))} punten`].filter(Boolean).join(', ')}</p>
        </div>
        <div className="rij">
          {werk.length > 0 && (
            <button className="knop" onClick={() => setUploaden(!uploaden)} aria-expanded={uploaden}>
              <Upload size={18} aria-hidden /> Werk toevoegen
            </button>
          )}
          <Menu
            label="Meer"
            items={[
              { label: 'Toets en rubric bewerken', icoon: <Pencil size={16} />, actie: () => navigeer(`/toets/${toets.id}/opzet`) },
              { label: 'Cijferlijst exporteren (CSV)', icoon: <Download size={16} />, actie: exporteerCijfers },
              { label: 'Feedback exporteren', icoon: <Download size={16} />, actie: exporteerFeedback },
              {
                label: 'Toets verwijderen',
                icoon: <Trash2 size={16} />,
                gevaar: true,
                actie: () => {
                  if (confirm(`"${toets.titel}" en al het werk erbij verwijderen?`)) {
                    verwijderToets(toets.id)
                    navigeer('/toetsen')
                  }
                },
              },
            ]}
          />
          {eerstVolgende && (
            <Link to={linkNaarInlevering(toets, eerstVolgende.i)} className="knop knop-primair">
              <Play size={18} aria-hidden /> Nakijken
            </Link>
          )}
        </div>
      </div>

      {werk.length > 0 && (
        <dl className="kerncijfers">
          <div>
            <dt>Leerlingen</dt>
            <dd>{werk.length}</dd>
          </div>
          <div>
            <dt>Vastgesteld</dt>
            <dd>
              {vastgesteld.length}
              <span className="zacht"> / {werk.length}</span>
            </dd>
          </div>
          <div>
            <dt>Gemiddeld</dt>
            <dd>{gemiddelde !== null ? getal(gemiddelde, 1) : '–'}</dd>
          </div>
          <div>
            <dt>Voldoende</dt>
            <dd>{cijfers.length ? `${Math.round((voldoende / cijfers.length) * 100)}%` : '–'}</dd>
          </div>
        </dl>
      )}

      {uploaden && <UploadPaneel toets={toets} onKlaar={() => setUploaden(false)} />}

      {(teLezen.length > 0 || teBeoordelen.length > 0 || bezig) && (
        <section className="sectie actiebalk">
          {bezig ? (
            <span role="status" className="cijfers">
              {bezig.tekst}: {bezig.klaar} van {bezig.totaal}…
            </span>
          ) : (
            <>
              <span>
                {teLezen.length > 0 && <>{teLezen.length} handschrift nog niet gelezen. </>}
                {teBeoordelen.length > 0 && <>{teBeoordelen.length} klaar voor een AI-voorstel.</>}
              </span>
              <div className="rij">
                {teLezen.length > 0 && (
                  <button className="knop" onClick={() => void leesAlles()}>
                    <Image size={18} aria-hidden /> Laten lezen
                  </button>
                )}
                {teBeoordelen.length > 0 && (
                  <button className="knop knop-primair" onClick={() => void beoordeelAlles()}>
                    <Sparkles size={18} aria-hidden /> AI-voorstellen maken
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      )}
      {fouten.length > 0 && (
        <div className="sectie">
          <Melding soort="fout">
            <ul>
              {fouten.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </Melding>
        </div>
      )}

      {werk.length > 0 && (
        <section className="sectie">
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'leerlingen'} onClick={() => setTab('leerlingen')}>
              Leerlingen
            </button>
            <button role="tab" aria-selected={tab === 'resultaten'} onClick={() => setTab('resultaten')}>
              Resultaten
            </button>
          </div>

          {tab === 'resultaten' ? (
            <Resultaten toets={toets} werk={vastgesteld.map((x) => x.i)} />
          ) : (
            <>
              <div className="lijstbalk">
                <div className="segment" role="group" aria-label="Filter">
                  {(
                    [
                      ['alles', `Alles ${werk.length}`],
                      ['te-doen', `Te doen ${werk.length - vastgesteld.length}`],
                      ['vastgesteld', `Klaar ${vastgesteld.length}`],
                    ] as [Filter, string][]
                  ).map(([waarde, label]) => (
                    <button key={waarde} aria-pressed={filter === waarde} onClick={() => setFilter(waarde)}>
                      {label}
                    </button>
                  ))}
                </div>
                <label className="zoekveld">
                  <Search size={16} aria-hidden />
                  <input value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek leerling" aria-label="Zoek leerling" />
                </label>
              </div>
              <table className="tabel">
                <thead>
                  <tr>
                    <th>Leerling</th>
                    <th>Werk</th>
                    <th>Status</th>
                    <th className="rechts">Cijfer</th>
                    <th>
                      <span className="sr-only">Acties</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {zichtbaar.map(({ i, status }) => {
                    const scans = i.paginas.filter((p) => p.soort === 'afbeelding').length
                    const naam = naamVan(i.leerlingcode)
                    const b = berekenCijfer(toets.criteria, i, instellingen.cijfer)
                    const bewerkt = bewerkCode?.id === i.id
                    return (
                      <tr key={i.id}>
                        <td>
                          {bewerkt ? (
                            <span className="rij" style={{ gap: '0.3rem' }}>
                              <input
                                autoFocus
                                aria-label="Nieuwe leerlingcode"
                                value={bewerkCode.waarde}
                                style={{ width: '8rem', minHeight: '2rem', padding: '0.2rem 0.5rem' }}
                                onChange={(e) => setBewerkCode({ id: i.id, waarde: e.target.value })}
                                onKeyDown={(e) => (e.key === 'Enter' ? bewaarCode() : e.key === 'Escape' && setBewerkCode(null))}
                              />
                              <button className="knop-icoon" aria-label="Code opslaan" onClick={bewaarCode}>
                                <Check size={16} />
                              </button>
                            </span>
                          ) : (
                            <span className="rij" style={{ gap: '0.4rem' }}>
                              <Link to={linkNaarInlevering(toets, i)}>
                                <strong>{i.leerlingcode}</strong>
                              </Link>
                              {naam && <span className="zacht">{naam}</span>}
                              <button
                                className="knop-icoon rij-actie"
                                aria-label={`Code van ${i.leerlingcode} wijzigen`}
                                onClick={() => setBewerkCode({ id: i.id, waarde: i.leerlingcode })}
                              >
                                <Pencil size={14} />
                              </button>
                            </span>
                          )}
                        </td>
                        <td className="zacht">
                          <span className="rij" style={{ gap: '0.35rem' }}>
                            {scans ? <Image size={15} aria-hidden /> : <FileText size={15} aria-hidden />}
                            {scans ? `${scans} scan${scans === 1 ? '' : 's'}` : 'Getypt'}
                          </span>
                        </td>
                        <td>
                          <StatusLabel status={status} />
                        </td>
                        <td className="rechts cijfers">
                          {i.cijfer !== undefined ? (
                            <strong className={i.cijfer < 5.5 ? 'onvoldoende' : undefined}>{getal(i.cijfer, instellingen.cijfer.decimalen)}</strong>
                          ) : i.beoordeling && b.cijfer !== null && b.open === 0 ? (
                            <span className="zacht">{getal(b.cijfer, instellingen.cijfer.decimalen)}</span>
                          ) : (
                            <span className="zacht">–</span>
                          )}
                        </td>
                        <td className="rechts">
                          <button
                            className="knop-icoon rij-actie"
                            aria-label={`Werk van ${i.leerlingcode} verwijderen`}
                            onClick={() => confirm(`Werk van ${i.leerlingcode} verwijderen?`) && verwijderInlevering(i.id)}
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                  {zichtbaar.length === 0 && (
                    <tr>
                      <td colSpan={5} className="zacht">
                        Geen leerlingen gevonden.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </>
          )}
        </section>
      )}
    </div>
  )
}

/** Cijferverdeling en gemiddelde score per criterium, over vastgestelde cijfers. */
function Resultaten({ toets, werk }: { toets: Toets; werk: Inlevering[] }) {
  if (werk.length === 0) return <p className="zacht">Resultaten verschijnen zodra je cijfers hebt vastgesteld.</p>

  const verdeling = Array.from({ length: 10 }, (_, n) => werk.filter((i) => Math.min(10, Math.max(1, Math.round(i.cijfer!))) === n + 1).length)
  const hoogste = Math.max(...verdeling, 1)
  const perCriterium = toets.criteria.map((c) => {
    const punten = werk.map((i) => puntenVanOordeel(c, i.oordelen[c.id]?.niveauId)).filter((p): p is number => p !== null)
    const gem = punten.length ? punten.reduce((a, b) => a + b, 0) / punten.length : 0
    return { c, gem, max: maxPunten(c), fractie: maxPunten(c) ? gem / maxPunten(c) : 0 }
  })
  const zwakste = [...perCriterium].sort((a, b) => a.fractie - b.fractie)[0]

  return (
    <div className="resultaten">
      <figure>
        <figcaption className="sectiekop">Cijferverdeling</figcaption>
        <div className="histogram" role="img" aria-label={verdeling.map((n, i) => `${i + 1}: ${n}`).join(', ')}>
          {verdeling.map((n, i) => (
            <div key={i} className="kolom">
              <span className="kolom-aantal cijfers">{n || ''}</span>
              <div className={`kolom-staaf ${i + 1 < 6 ? 'laag' : ''}`} style={{ height: `${(n / hoogste) * 100}%` }} />
              <span className="kolom-label cijfers">{i + 1}</span>
            </div>
          ))}
        </div>
      </figure>
      <figure>
        <figcaption className="sectiekop">Gemiddeld per criterium</figcaption>
        <div className="stapel" style={{ gap: '0.85rem' }}>
          {perCriterium.map(({ c, gem, max, fractie }) => (
            <div key={c.id} className="criteriumbalk">
              <div className="rij" style={{ justifyContent: 'space-between' }}>
                <span>{c.naam}</span>
                <span className="cijfers zacht">
                  {getal(gem, 1)} / {getal(max)}
                </span>
              </div>
              <div className="voortgang-balk">
                <div style={{ width: `${fractie * 100}%`, background: 'var(--accent)' }} />
              </div>
            </div>
          ))}
        </div>
        {zwakste && werk.length >= 3 && zwakste.fractie < 0.6 && (
          <p className="klein zacht" style={{ marginTop: '1rem' }}>
            Aandachtspunt voor de klas: <strong>{zwakste.c.naam}</strong>.
          </p>
        )}
      </figure>
    </div>
  )
}
