import { Check, ClipboardList, Keyboard, LayoutDashboard, Moon, PanelLeftClose, PanelLeftOpen, Search, Settings, Sun, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { api, type ModelInfo } from '../lib/api'
import { useSneltoetsen } from '../lib/sneltoetsen'
import { useStore } from '../lib/store'
import Snelzoeken from './Snelzoeken'
import { Dialoog } from './ui'

export const SNELTOETSEN_HULP: [string, string][] = [
  ['J / K', 'Volgende / vorige leerling (rubric)'],
  ['↓ / ↑ en Enter', 'Criterium kiezen en openen (rubric)'],
  ['Shift + A', 'Alle voorstellen overnemen (rubric)'],
  ['V', 'Cijfer vaststellen (rubric)'],
  ['← / →', 'Vorig / volgend criterium'],
  ['1 – 9', 'Niveau kiezen'],
  ['+ / −', 'Punt meer / minder'],
  ['A / X', 'Voorstel accepteren / afwijzen'],
  ['Esc', 'Terug naar de rubric'],
  ['Ctrl + Enter', 'Transcriptie bevestigen'],
  ['Ctrl + K', 'Snelzoeken'],
  ['[', 'Menu in- of uitklappen'],
  ['?', 'Dit overzicht tonen'],
]

function useMediaQuery(query: string) {
  const [past, setPast] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const mq = matchMedia(query)
    const wissel = () => setPast(mq.matches)
    mq.addEventListener('change', wissel)
    return () => mq.removeEventListener('change', wissel)
  }, [query])
  return past
}

function useEffectiefThema() {
  const { instellingen } = useStore()
  const systeemDonker = useMediaQuery('(prefers-color-scheme: dark)')
  return instellingen.thema === 'systeem' ? (systeemDonker ? 'donker' : 'licht') : instellingen.thema
}

export default function Layout() {
  const { instellingen, wijzigInstellingen } = useStore()
  const thema = useEffectiefThema()
  const locatie = useLocation()
  const smal = useMediaQuery('(max-width: 760px)')
  const [openOpSmal, setOpenOpSmal] = useState(false)
  const [hulp, setHulp] = useState(false)
  const [zoeken, setZoeken] = useState(false)
  const [modellen, setModellen] = useState<ModelInfo[] | null>(null)
  const [backendFout, setBackendFout] = useState(false)

  // Op een breed scherm onthoudt de tool de keuze; op een smal scherm begint het menu altijd ingeklapt
  // Op de nakijkschermen staat het menu standaard ingeklapt, voor ruimte voor tekst en rubric (keuze #37)
  const opNakijk = /\/nakijken\//.test(locatie.pathname)
  const [nakijkMenuOpen, setNakijkMenuOpen] = useState(false)
  const ingeklapt = smal ? !openOpSmal : opNakijk ? !nakijkMenuOpen : instellingen.menuIngeklapt
  const wisselMenu = () =>
    smal
      ? setOpenOpSmal((o) => !o)
      : opNakijk
        ? setNakijkMenuOpen((o) => !o)
        : wijzigInstellingen({ menuIngeklapt: !instellingen.menuIngeklapt })

  useEffect(() => setOpenOpSmal(false), [locatie.pathname])

  useEffect(() => {
    document.documentElement.dataset.thema = thema
    document.documentElement.style.setProperty('--tekstgrootte', String(instellingen.tekstgrootte))
  }, [thema, instellingen.tekstgrootte])

  useEffect(() => {
    api
      .modellen()
      .then((m) => {
        setModellen(m)
        setBackendFout(false)
      })
      .catch(() => setBackendFout(true))
  }, [])

  useSneltoetsen({ '?': () => setHulp(true), '[': wisselMenu, 'mod+k': () => setZoeken(true) })

  const beoordelaar = modellen?.find((m) => m.id === instellingen.beoordelingsmodel)
  const verbinding = backendFout ? 'Backend niet bereikbaar' : beoordelaar ? beoordelaar.naam.replace(' (geen echte AI)', '') : 'Verbinden…'
  const toetsenActief = locatie.pathname.startsWith('/toets')

  const items = [
    { naar: '/', label: 'Dashboard', icoon: LayoutDashboard, actief: locatie.pathname === '/' },
    { naar: '/toetsen', label: 'Toetsen', icoon: ClipboardList, actief: toetsenActief },
    { naar: '/leerlingen', label: 'Leerlingen', icoon: Users, actief: locatie.pathname === '/leerlingen' },
    { naar: '/instellingen', label: 'Instellingen', icoon: Settings, actief: locatie.pathname === '/instellingen' },
  ]

  return (
    <div className="app">
      <a href="#inhoud" className="sr-only">
        Naar de inhoud
      </a>
      <aside className={`zijmenu ${ingeklapt ? 'ingeklapt' : ''}`} aria-label="Menu">
        <div className="zijmenu-kop">
          <NavLink to="/" className="merk" title="NakijkAssistent">
            <span className="merk-teken" aria-hidden>
              <Check size={16} strokeWidth={3} />
            </span>
            <span className="label">NakijkAssistent</span>
          </NavLink>
          <button
            className="knop-icoon"
            onClick={wisselMenu}
            aria-expanded={!ingeklapt}
            aria-label={ingeklapt ? 'Menu uitklappen ([)' : 'Menu inklappen ([)'}
            title={ingeklapt ? 'Menu uitklappen ([)' : 'Menu inklappen ([)'}
          >
            {ingeklapt ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>

        <button className="zijmenu-knop zoekknop" onClick={() => setZoeken(true)} title={ingeklapt ? 'Zoeken (Ctrl+K)' : undefined}>
          <Search size={18} aria-hidden />
          <span className="label">Zoeken</span>
          <kbd className="label">Ctrl K</kbd>
          {ingeklapt && <span className="sr-only">Zoeken</span>}
        </button>

        <nav className="nav" aria-label="Hoofdmenu">
          {items.map(({ naar, label, icoon: Icoon, actief }) => (
            <Link key={naar} to={naar} aria-current={actief ? 'page' : undefined} title={ingeklapt ? label : undefined} aria-label={ingeklapt ? label : undefined}>
              <Icoon size={19} aria-hidden />
              <span className="label">{label}</span>
            </Link>
          ))}
        </nav>

        <div className="zijmenu-voet">
          <span className="verbinding" title={backendFout ? 'Start de backend; zie README' : verbinding}>
            <span className={`verbinding-stip ${backendFout ? 'uit' : ''}`} aria-hidden />
            <span className="label">{verbinding}</span>
            {ingeklapt && <span className="sr-only">{verbinding}</span>}
          </span>
          <button
            className="zijmenu-knop"
            onClick={() => wijzigInstellingen({ thema: thema === 'donker' ? 'licht' : 'donker' })}
            title={ingeklapt ? (thema === 'donker' ? 'Lichte modus' : 'Donkere modus') : undefined}
          >
            {thema === 'donker' ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
            <span className="label">{thema === 'donker' ? 'Lichte modus' : 'Donkere modus'}</span>
            {ingeklapt && <span className="sr-only">{thema === 'donker' ? 'Lichte modus' : 'Donkere modus'}</span>}
          </button>
          <button className="zijmenu-knop" onClick={() => setHulp(true)} title={ingeklapt ? 'Sneltoetsen (?)' : undefined}>
            <Keyboard size={18} aria-hidden />
            <span className="label">Sneltoetsen</span>
            {ingeklapt && <span className="sr-only">Sneltoetsen</span>}
          </button>
        </div>
      </aside>

      <main id="inhoud" className="inhoud">
        <Outlet />
      </main>

      <Snelzoeken open={zoeken} onSluit={() => setZoeken(false)} />

      <Dialoog open={hulp} onSluit={() => setHulp(false)} titel="Sneltoetsen">
        <div className="sneltoetsen">
          {SNELTOETSEN_HULP.map(([toets, uitleg]) => (
            <div key={toets} style={{ display: 'contents' }}>
              <span>
                <kbd>{toets}</kbd>
              </span>
              <span>{uitleg}</span>
            </div>
          ))}
        </div>
        <button className="knop" onClick={() => setHulp(false)}>
          Sluiten
        </button>
      </Dialoog>
    </div>
  )
}
