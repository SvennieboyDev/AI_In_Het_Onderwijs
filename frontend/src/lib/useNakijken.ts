// Gedeelde nakijklogica voor het rubricoverzicht en het criteriumscherm.
// De AI doet voorstellen; alleen de docent legt besluiten en het cijfer vast (PvE-eis 1).

import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToast } from '../components/ui'
import type { Criterium, CriteriumVoorstel, Oordeel } from '../types'
import { berekenCijfer, getal, maxPunten, oordeelPunten } from './cijfer'
import { bepaalStatus, linkNaarInlevering, maakBeoordeling } from './nakijken'
import { useMarkeerGeopend, useStore } from './store'

export type CriteriumToon = 'goed' | 'let-op' | 'info' | 'neutraal'

export interface CriteriumStatus {
  label: string
  toon: CriteriumToon
  docentMoet: boolean // geel: de docent moet dit criterium zelf beoordelen
}

export function criteriumStatus(o: Oordeel | undefined, v: CriteriumVoorstel | undefined): CriteriumStatus {
  if (o?.besluit && o.niveauId) {
    return { label: o.besluit === 'geaccepteerd' ? 'Voorstel geaccepteerd' : 'Beoordeeld door docent', toon: 'goed', docentMoet: false }
  }
  if (o?.besluit === 'afgewezen') return { label: 'Voorstel afgewezen, kies een niveau', toon: 'let-op', docentMoet: true }
  if (v?.status === 'docent-moet-beoordelen') return { label: 'Docent moet beoordelen', toon: 'let-op', docentMoet: true }
  if (v) return { label: `AI-voorstel, zekerheid ${v.zekerheid}`, toon: 'info', docentMoet: false }
  return { label: 'Nog niet beoordeeld', toon: 'neutraal', docentMoet: false }
}

export function useNakijken(toetsId: string | undefined, inleveringId: string | undefined) {
  const { toetsen, inleveringen, leerlingen, instellingen, wijzigInlevering } = useStore()
  const navigeer = useNavigate()
  const toast = useToast()
  const toets = toetsen.find((t) => t.id === toetsId)
  const inlevering = inleveringen.find((i) => i.id === inleveringId)
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState<string>()
  useMarkeerGeopend(toets?.id)

  const reeks = useMemo(
    () => inleveringen.filter((i) => i.toetsId === toetsId).sort((a, b) => a.leerlingcode.localeCompare(b.leerlingcode, 'nl', { numeric: true })),
    [inleveringen, toetsId],
  )
  const positie = reeks.findIndex((i) => i.id === inleveringId)
  const vastgesteld = inlevering?.cijfer !== undefined
  const criteria = toets?.criteria ?? []
  const voorstelVan = (id: string) => inlevering?.beoordeling?.voorstellen.find((v) => v.criteriumId === id)
  const berekening = toets && inlevering ? berekenCijfer(criteria, inlevering, instellingen.cijfer) : null

  const zetOordeel = (c: Criterium, oordeel: Oordeel) => {
    if (!inlevering || vastgesteld) return
    wijzigInlevering(inlevering.id, (i) => ({ oordelen: { ...i.oordelen, [c.id]: oordeel } }))
  }

  /** Niveau kiezen; gelijk aan het AI-voorstel telt als accepteren. */
  const kiesNiveau = (c: Criterium, niveauId: string) => {
    const v = voorstelVan(c.id)
    const zelfde = v?.status === 'voorstel' && v.niveauId === niveauId
    zetOordeel(c, { niveauId, besluit: zelfde ? 'geaccepteerd' : 'aangepast' })
  }

  /** Eigen puntenaantal; het niveau volgt uit de punten. */
  const zetPunten = (c: Criterium, punten: number) => {
    const p = Math.max(0, Math.min(maxPunten(c), punten))
    const gesorteerd = [...c.niveaus].sort((a, b) => a.punten - b.punten)
    const niveau = [...gesorteerd].reverse().find((n) => n.punten <= p) ?? gesorteerd[0]
    const v = voorstelVan(c.id)
    const zelfde = v?.status === 'voorstel' && v.niveauId === niveau.id && niveau.punten === p
    zetOordeel(c, { niveauId: niveau.id, punten: niveau.punten === p ? undefined : p, besluit: zelfde ? 'geaccepteerd' : 'aangepast' })
  }

  const accepteer = (c: Criterium) => {
    const v = voorstelVan(c.id)
    if (v?.status === 'voorstel' && v.niveauId) zetOordeel(c, { niveauId: v.niveauId, besluit: 'geaccepteerd' })
  }
  const wijsAf = (c: Criterium) => {
    if (voorstelVan(c.id)) zetOordeel(c, { niveauId: null, besluit: 'afgewezen' })
  }
  const puntenVan = (c: Criterium) => oordeelPunten(c, inlevering?.oordelen[c.id]?.besluit ? inlevering.oordelen[c.id] : undefined)

  const neemAllesOver = () => {
    if (!inlevering?.beoordeling || vastgesteld) return
    const oordelen = { ...inlevering.oordelen }
    let n = 0
    for (const v of inlevering.beoordeling.voorstellen) {
      if (v.status === 'voorstel' && v.niveauId && !oordelen[v.criteriumId]?.besluit) {
        oordelen[v.criteriumId] = { niveauId: v.niveauId, besluit: 'geaccepteerd' }
        n++
      }
    }
    wijzigInlevering(inlevering.id, { oordelen })
    const open = criteria.filter((c) => !oordelen[c.id]?.besluit || !oordelen[c.id]?.niveauId).length
    toast(`${n} ${n === 1 ? 'voorstel' : 'voorstellen'} overgenomen${open ? `, ${open} zelf beoordelen` : ''}`)
  }

  const naarLeerling = (stap: number) => {
    const doel = reeks[positie + stap]
    if (doel && toets) navigeer(linkNaarInlevering(toets, doel))
  }

  const stelVast = () => {
    if (!inlevering || !toets || !berekening || berekening.open > 0 || berekening.cijfer === null || vastgesteld) return
    wijzigInlevering(inlevering.id, { cijfer: berekening.cijfer, vastgesteldOp: new Date().toISOString() })
    toast(`Cijfer ${getal(berekening.cijfer, instellingen.cijfer.decimalen)} vastgesteld voor ${inlevering.leerlingcode}`)
    const volgende = reeks.slice(positie + 1).find((i) => i.cijfer === undefined)
    if (volgende) navigeer(linkNaarInlevering(toets, volgende))
  }

  const heropen = () => inlevering && wijzigInlevering(inlevering.id, { cijfer: undefined, vastgesteldOp: undefined })

  async function maakVoorstel() {
    if (!inlevering || !toets) return
    setBezig(true)
    setFout(undefined)
    try {
      wijzigInlevering(inlevering.id, await maakBeoordeling(inlevering, toets, leerlingen, instellingen))
    } catch (e) {
      setFout((e as Error).message)
    } finally {
      setBezig(false)
    }
  }

  return {
    toets,
    inlevering,
    criteria,
    reeks,
    positie,
    vastgesteld,
    berekening,
    instellingen,
    status: toets && inlevering ? bepaalStatus(inlevering, toets) : null,
    voorstelVan,
    statusVan: (c: Criterium) => criteriumStatus(inlevering?.oordelen[c.id], voorstelVan(c.id)),
    puntenVan,
    kiesNiveau,
    zetPunten,
    accepteer,
    wijsAf,
    neemAllesOver,
    naarLeerling,
    stelVast,
    heropen,
    maakVoorstel,
    bezig,
    fout,
    feedback: inlevering?.feedback ?? '',
    zetFeedback: (feedback: string) => inlevering && wijzigInlevering(inlevering.id, { feedback }),
  }
}
