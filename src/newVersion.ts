// Melding na het bijwerken van de app (F41). De werking komt uit pwa-basis (zoals in Timer en Lijstjes).
import { nieuweVersieMeldingen, type ReleaseMelding, versieGezien } from 'pwa-basis'
import { ENABLED_KEY, STORAGE_KEY } from './storage'
import { DECLARED_KEY } from './declared'
import { HOURS_ENABLED_KEY, HOURS_KEY, RUBRIEKEN_KEY } from './hours'
import { RELEASE_TEKSTEN } from './releaseTekst'
import { voorvoegsel } from './storageKey'
import { TRIPS_KEY } from './trips'

/**
 * De versie van de app die het laatst is geopend: `woonwerk-laatst-geopende-versie`, in de testversie
 * `woonwerk-test-laatst-geopende-versie`, zodat sluiten in de testversie de melding in de echte app niet wegneemt.
 */
export function laatsteVersieKey(): string {
  return `${voorvoegsel()}laatst-geopende-versie`
}

// Staat een van deze er al, dan is de app eerder gebruikt (ook als hij van voor F41 is).
const BESTAANDE_GEGEVENS = [
  STORAGE_KEY,
  ENABLED_KEY,
  DECLARED_KEY,
  HOURS_KEY,
  RUBRIEKEN_KEY,
  HOURS_ENABLED_KEY,
  TRIPS_KEY,
  'spraak-aan',
  'laatst-geopende-versie',
  'installatievraag-later',
]

/**
 * Wat er gemeld moet worden bij het openen: leeg bij de eerste keer openen (dan is de app net geïnstalleerd, niet
 * bijgewerkt), als deze versie al geopend is, of als er geen tekst is.
 */
export function teMeldenBijOpenen(huidig: string): ReleaseMelding[] {
  try {
    return nieuweVersieMeldingen({
      huidig,
      sleutel: laatsteVersieKey(),
      teksten: RELEASE_TEKSTEN,
      eerderGebruikt: () =>
        [...BESTAANDE_GEGEVENS, `${voorvoegsel()}installatievraag-later`].some((key) => localStorage.getItem(key) !== null),
    })
  } catch {
    return []
  }
}

/** Onthoudt dat deze versie is geopend en gemeld. */
export function markVersionSeen(huidig: string): void {
  versieGezien(laatsteVersieKey(), huidig)
}
