// Gebruik meten (F39): anoniem tellen met GoatCounter, zonder cookies en zonder script van GoatCounter.
// Alleen de naam van de telling gaat weg, nooit wat je invult. Starten en installeren komen uit pwa-basis;
// WoonWerk telt daarnaast het openen van elk overzicht.
// Starten gaat via pwa-basis (startMeten); de andere tellingen verstuurt WoonWerk zelf, op dezelfde manier. Alle tellingen beginnen met "woonwerk-".
// De testversie (submap test/) telt niet, de tests en de computer van de ontwikkelaar ook niet.
import {
  type MetenOpties,
  type Telling as BasisTelling,
  magTellen,
  setMetenVoorTest as setBasisVoorTest,
  startMeten as startMetenBasis,
  telUrl,
} from 'pwa-basis'
import { voorvoegsel } from './storageKey'

const COUNT_URL = 'https://steenmetzg.goatcounter.com/count'

type Overzicht = 'thuis' | 'trein' | 'fiets' | 'auto' | 'vrij' | 'uren'
export type Telling = BasisTelling | `overzicht-${Overzicht}`

const OVERZICHT_TITELS: Record<Overzicht, string> = {
  thuis: 'Thuis',
  trein: 'Trein',
  fiets: 'Fiets',
  auto: 'Auto',
  vrij: 'Vrij',
  uren: 'Uren',
}

/** De instellingen voor pwa-basis. De testversie telt niet, dus `test` is altijd false. */
export function meten(): MetenOpties {
  return { app: 'woonwerk', naam: 'WoonWerk', test: false, voorvoegsel: voorvoegsel() }
}

interface Plek {
  hostname: string
  pathname: string
}

// Voor de tests: een andere plek en een andere manier van versturen.
let plekVoorTest: Plek | null = null
let verstuurVoorTest: ((url: string) => void) | null = null
export function setMetenVoorTest(plek: Plek | null, send: ((url: string) => void) | null) {
  plekVoorTest = plek
  verstuurVoorTest = send
  setBasisVoorTest(plek, send)
}

function plek(): Plek {
  return plekVoorTest ?? window.location
}

function isTestversie(): boolean {
  return plek().pathname.includes('/test/')
}

function isOverzicht(telling: Telling): telling is `overzicht-${Overzicht}` {
  return telling.startsWith('overzicht-')
}

/** Het adres van één telling, met alleen de naam en de titel. */
export function countUrl(telling: Telling, rnd = Math.random().toString(36).slice(2)): string {
  if (!isOverzicht(telling)) return telUrl(meten(), telling, rnd)
  const scherm = telling.slice('overzicht-'.length) as Overzicht
  const params = new URLSearchParams({
    p: `woonwerk-${telling}`,
    t: `WoonWerk overzicht ${OVERZICHT_TITELS[scherm]}`,
    e: 'true',
    rnd,
  })
  return `${COUNT_URL}?${params}`
}

function verstuur(url: string) {
  if (navigator.sendBeacon?.(url)) return
  new Image().src = url
}

/** Telt één keer; geen internet, de testversie of een fout: dan gebeurt er niets, ook niet later. */
export function tel(telling: Telling) {
  try {
    if (isTestversie()) return
    if (!magTellen(plek(), navigator.onLine)) return
    ;(verstuurVoorTest ?? verstuur)(countUrl(telling))
  } catch {
    // Tellen is nooit belangrijker dan de app zelf.
  }
}

/** Onthoudt dat de installatie op een iPhone of iPad al geteld is (de sleutel staat in pwa-basis). */
export function iosInstallatieKey(): string {
  return `${voorvoegsel()}installatie-geteld`
}

/**
 * Eén keer bij het openen van de app: telt de start, op een iPhone de eerste start vanaf het beginscherm ook als
 * installatie (pwa-basis). Een installatie op Android telt pwa-basis bij Installeren in de installatievraag.
 */
export function startMeten() {
  if (isTestversie()) return
  startMetenBasis(meten())
}

/** De telling voor het openen van een scherm, of `null` als het geen overzicht is. */
export function overviewTelling(screen: string): Telling | null {
  return screen in OVERZICHT_TITELS ? (`overzicht-${screen}` as Telling) : null
}
