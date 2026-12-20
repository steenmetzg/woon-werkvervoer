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
