import type { ReleaseTeksten } from 'pwa-basis'

/**
 * De teksten bij de melding "Nieuwe versie geïnstalleerd" (F41), zoals in Timer en Lijstjes (de werking komt uit
 * pwa-basis).
 *
 * - `releases`: één tekst per release (x.y, bijv. "1.28"). Die zie je één keer, bij de eerste versie van die release
 *   die je opent. Sla je releases over, dan zie je de teksten van alle releases die je miste, de nieuwste eerst.
 * - `versies`: eventueel een extra tekst per versie (x.y.z, bijv. "1.27.1"), niet verplicht. Die zie je alleen als je
 *   precies die versie opent.
 * Geen tekst (of een lege tekst ''), dan komt er geen melding.
 *
 * Een icoon in de tekst zet je tussen blokhaken:
 *   [klokplus]  het klokje met plusje (uren toevoegen)
 *   [micplus]   de microfoon met plusje (regel inspreken)
 *   [microfoon] de microfoon
 *   [potlood]   het potloodje (ritomschrijving)
 *   [klok]      het klokje
 */
export const RELEASE_TEKSTEN: ReleaseTeksten = {
  releases: {
    // WoonWerk gebruikt de gedeelde code uit pwa-basis; voor de gebruiker verandert er niets: geen eigen tekst.
    '1.28': '',
    '1.27':
      'Nieuw: automatische backup. Kies in de instellingen Google Drive of Telefoon, dan maakt WoonWerk elke dag vanzelf een backup als er iets is veranderd.',
    '1.26':
      'Je kan nu standaard regels per rubriek instellen. Die regel wordt toegevoegd als je uren via de knop [klokplus] invoert.',
  },
  versies: {
    '1.27.1': 'De automatische backup maakt in Google Drive niet meer een tweede map WoonWerk backups aan.',
  },
}
