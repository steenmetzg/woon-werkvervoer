import { Clock, ClockPlus, Mic, PenLine, X, type LucideIcon } from 'lucide-react'
import type { ReleaseMelding } from 'pwa-basis'
import MicPlus from './MicPlus'

// De iconen die in een releasetekst tussen blokhaken mogen staan (zie releaseTekst.ts).
const ICONEN: Record<string, { Icon: LucideIcon; naam: string }> = {
  klokplus: { Icon: ClockPlus, naam: 'klokje met plusje' },
  micplus: { Icon: MicPlus, naam: 'microfoon met plusje' },
  microfoon: { Icon: Mic, naam: 'microfoon' },
  potlood: { Icon: PenLine, naam: 'potloodje' },
  klok: { Icon: Clock, naam: 'klokje' },
}

/** Zet "[klokplus]" in de tekst om in het icoon zelf. */
function metIconen(tekst: string) {
  return tekst.split(/(\[[a-z]+\])/).map((deel, i) => {
    const icoon = ICONEN[deel.slice(1, -1)]
    if (!deel.startsWith('[') || !icoon) return deel
    const { Icon, naam } = icoon
    return (
      <span key={i} className="inline-icon" role="img" aria-label={naam}>
        <Icon size={16} strokeWidth={1.75} aria-hidden />
      </span>
    )
  })
}

/**
 * Melding na het bijwerken van de app (F41): titel met het versienummer en de teksten van de releases die je nog niet
 * zag (met "Nieuw in x.y" als het er meer zijn), en de extra tekst van deze versie.
 */
export default function NewVersion({ meldingen, onClose }: { meldingen: ReleaseMelding[]; onClose: () => void }) {
  return (
    <section className="new-version" aria-label="Nieuwe versie">
      <div>
        <strong>Nieuwe versie geïnstalleerd (v{__APP_VERSION__})</strong>
        {meldingen.map((m) => (
          <div key={m.release}>
            {meldingen.length > 1 && <h3 className="new-version-release">Nieuw in {m.release}</h3>}
            {m.tekst && <p>{metIconen(m.tekst)}</p>}
            {m.extra && <p>{metIconen(m.extra)}</p>}
          </div>
        ))}
      </div>
      <button type="button" className="new-version-close" aria-label="Melding nieuwe versie sluiten" onClick={onClose}>
        <X size={18} strokeWidth={1.75} aria-hidden />
      </button>
    </section>
  )
}
