// Snelzoeken (Ctrl+K): spring direct naar een toets, leerling, pagina of actie.

import { ClipboardList, FileText, LayoutDashboard, Moon, Plus, Search, Settings, Users } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { linkNaarInlevering } from '../lib/nakijken'
import { useStore } from '../lib/store'

interface Item {
  id: string
  label: string
  sub?: string
  icoon: ReactNode
  actie: () => void
}

export default function Snelzoeken({ open, onSluit }: { open: boolean; onSluit: () => void }) {
  const { toetsen, inleveringen, leerlingen, instellingen, wijzigInstellingen } = useStore()
  const navigeer = useNavigate()
  const ref = useRef<HTMLDialogElement>(null)
  const invoer = useRef<HTMLInputElement>(null)
  const [zoek, setZoek] = useState('')
  const [actief, setActief] = useState(0)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      setZoek('')
      setActief(0)
      d.showModal()
      invoer.current?.focus()
    }
    if (!open && d.open) d.close()
  }, [open])

  const items = useMemo<Item[]>(() => {
    const ga = (pad: string) => () => navigeer(pad)
    const basis: Item[] = [
      { id: 'p-dash', label: 'Dashboard', icoon: <LayoutDashboard size={17} />, actie: ga('/') },
      { id: 'p-toetsen', label: 'Toetsen', icoon: <ClipboardList size={17} />, actie: ga('/toetsen') },
      { id: 'p-leer', label: 'Leerlingen', icoon: <Users size={17} />, actie: ga('/leerlingen') },
      { id: 'p-inst', label: 'Instellingen', icoon: <Settings size={17} />, actie: ga('/instellingen') },
      { id: 'a-nieuw', label: 'Nieuwe toets', icoon: <Plus size={17} />, actie: ga('/toets/nieuw') },
      {
        id: 'a-thema',
        label: instellingen.thema === 'donker' ? 'Lichte modus' : 'Donkere modus',
        icoon: <Moon size={17} />,
        actie: () => wijzigInstellingen({ thema: instellingen.thema === 'donker' ? 'licht' : 'donker' }),
      },
    ]
    const toetsItems: Item[] = toetsen.map((t) => ({
      id: t.id,
      label: t.titel,
      sub: [t.klas, 'toets'].filter(Boolean).join(', '),
      icoon: <ClipboardList size={17} />,
      actie: ga(`/toets/${t.id}`),
    }))
    const werkItems: Item[] = inleveringen.flatMap((i) => {
      const t = toetsen.find((x) => x.id === i.toetsId)
      if (!t) return []
      const naam = instellingen.namenTonen ? leerlingen.find((l) => l.code === i.leerlingcode)?.naam : undefined
      return [{ id: i.id, label: naam ? `${i.leerlingcode} ${naam}` : i.leerlingcode, sub: t.titel, icoon: <FileText size={17} />, actie: ga(linkNaarInlevering(t, i)) }]
    })
    return [...basis, ...toetsItems, ...werkItems]
  }, [toetsen, inleveringen, leerlingen, instellingen, navigeer, wijzigInstellingen])

  const q = zoek.trim().toLowerCase()
  const resultaten = (q ? items.filter((i) => `${i.label} ${i.sub ?? ''}`.toLowerCase().includes(q)) : items.slice(0, 9)).slice(0, 9)

  const kies = (item: Item | undefined) => {
    if (!item) return
    onSluit()
    item.actie()
  }

  return (
    <dialog ref={ref} className="snelzoeken" onClose={onSluit} aria-label="Snelzoeken" onClick={(e) => e.target === ref.current && onSluit()}>
      <label className="snelzoeken-veld">
        <Search size={18} aria-hidden />
        <input
          ref={invoer}
          value={zoek}
          placeholder="Zoek toets, leerling of actie"
          aria-label="Zoeken"
          onChange={(e) => {
            setZoek(e.target.value)
            setActief(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') (e.preventDefault(), setActief((a) => Math.min(resultaten.length - 1, a + 1)))
            if (e.key === 'ArrowUp') (e.preventDefault(), setActief((a) => Math.max(0, a - 1)))
            if (e.key === 'Enter') {
              // Niet laten doorgaan naar de sneltoetsen van de pagina eronder
              e.preventDefault()
              e.stopPropagation()
              kies(resultaten[actief])
            }
          }}
        />
        <kbd>Esc</kbd>
      </label>
      <ul className="snelzoeken-lijst" role="listbox">
        {resultaten.map((item, n) => (
          <li key={item.id} role="option" aria-selected={n === actief}>
            <button onClick={() => kies(item)} onMouseMove={() => setActief(n)}>
              <span className="zacht">{item.icoon}</span>
              <span>{item.label}</span>
              {item.sub && <span className="zacht klein">{item.sub}</span>}
            </button>
          </li>
        ))}
        {resultaten.length === 0 && <li className="zacht klein" style={{ padding: '0.75rem 1rem' }}>Niets gevonden.</li>}
      </ul>
    </dialog>
  )
}
