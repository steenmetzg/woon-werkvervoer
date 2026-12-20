import { sleutelVoorvoegsel } from 'pwa-basis'
import { isTestVersion } from './testVersion'

// Opslagnamen van de onderdelen uit pwa-basis (installatievraag, melding nieuwe versie, automatische backup,
// Drive-koppeling, backupmap). pwa-basis zet er altijd de naam van de app voor: "woonwerk-", in de testversie
// "woonwerk-test-". De gegevens van WoonWerk zelf (vervoer, uren, rubrieken, ritomschrijvingen, gedeclareerd)
// houden hun oude namen, zodat de testversie dezelfde gegevens blijft zien als de echte app.

/** Het voorvoegsel voor de opslag van pwa-basis, op het moment van vragen (de tests wisselen van adres). */
export function voorvoegsel(): string {
  return sleutelVoorvoegsel('woonwerk', isTestVersion())
}

/**
 * Oude naam (vóór 1.28.0) → nieuwe naam zonder voorvoegsel. Bij twee oude namen is de eerste die van de echte app
 * en de tweede die van de testversie; alleen één naam: de echte app en de testversie deelden hem.
 */
const OUDE_NAMEN: Record<string, [string, string?]> = {
  autobackup: ['autobackup', 'autobackup-test'],
  'drive-token': ['drive-token'],
  'installatie-geteld': ['installatie-geteld'],
  'installatievraag-later': ['installatievraag-later'],
  'laatst-geopende-versie': ['laatst-geopende-versie', 'laatst-geopende-versie-test'],
}

/**
 * Zet de instellingen van vóór 1.28.0 één keer over naar hun nieuwe naam, zodat je niets opnieuw hoeft te kiezen.
 * De oude namen blijven staan: een oudere versie (bijv. de echte app terwijl de testversie al nieuwer is) gebruikt
 * ze nog. Staat de nieuwe naam er al, dan gebeurt er niets.
 */
export function zetSleutelsOver(): void {
  const test = isTestVersion()
  const vv = voorvoegsel()
  for (const [nieuw, [echt, testNaam]] of Object.entries(OUDE_NAMEN)) {
    try {
      if (localStorage.getItem(vv + nieuw) !== null) continue
      const oud = (test && testNaam ? testNaam : echt)
      const waarde = localStorage.getItem(oud)
      if (waarde !== null) localStorage.setItem(vv + nieuw, waarde)
    } catch {
      // Geen opslag: dan valt er niets over te zetten.
    }
  }
}

// De gekozen backupmap staat in IndexedDB. Tot 1.28.4 in de database "woon-werkvervoer", sindsdien (pwa-basis) in
// "woonwerk-backupmap" (testversie "woonwerk-test-backupmap"); beide met de store "instellingen" en de sleutel
// "backupmap".
const OUDE_DATABASE = 'woon-werkvervoer'
const STORE = 'instellingen'
const KEY = 'backupmap'

function openDb(naam: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(naam, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function lees(db: IDBDatabase): Promise<unknown> {
  return new Promise((resolve) => {
    const request = db.transaction(STORE).objectStore(STORE).get(KEY)
    request.onsuccess = () => resolve(request.result ?? null)
    request.onerror = () => resolve(null)
  })
}

function schrijf(db: IDBDatabase, waarde: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(waarde, KEY)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

/**
 * Zet de backupmap van vóór 1.28.4 één keer over naar de plek waar pwa-basis hem zoekt, zodat je hem niet opnieuw hoeft
 * te kiezen. De oude blijft staan voor een oudere versie. Wacht hoogstens `ms` milliseconden: lukt het niet, dan start
 * de app gewoon (dan kies je de map hooguit opnieuw).
 */
export function zetBackupmapOver(ms = 2000): Promise<void> {
  if (typeof indexedDB === 'undefined') return Promise.resolve()
  const overzetten = (async () => {
    const nieuw = await openDb(`${voorvoegsel()}backupmap`)
    if ((await lees(nieuw)) !== null) return
    const map = await lees(await openDb(OUDE_DATABASE))
    if (map !== null) await schrijf(nieuw, map)
  })().catch(() => {})
  return Promise.race([overzetten, new Promise<void>((resolve) => setTimeout(resolve, ms))])
}
