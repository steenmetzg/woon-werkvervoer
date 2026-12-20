import type { BackupConfig, GelezenBackup } from 'pwa-basis'
import { parseDeclared, type Declared } from './declared'
import { lineCount, parseHours, parseRubrieken, type Hours, type Rubriek } from './hours'
import { voorvoegsel } from './storageKey'
import { isTestVersion } from './testVersion'
import { parseRegistrations, type Registrations } from './storage'
import { parseTrips, type Trips } from './trips'

const APP_ID = 'woon-werkvervoer'

export interface Backup {
  app: typeof APP_ID
  /** 1: één keuze per dag (tot en met WoonWerk 1.5); 2: een lijst keuzes per dag. */
  versie: 1 | 2
  gemaakt: string
  registraties: Registrations
  /** Vanaf WoonWerk 1.10: per vorm de laatst gedeclareerde dag. Oudere apps negeren dit veld. */
  gedeclareerd?: Declared
  /** Vanaf WoonWerk 1.17: de rubrieken en de uren per dag. Oudere apps negeren deze velden. */
  rubrieken?: Rubriek[]
  uren?: Hours
  /** Vanaf WoonWerk 1.21: de ritomschrijving per dag. Oudere apps negeren dit veld. */
  ritten?: Trips
}


export function createBackup(
  registrations: Registrations,
  declared: Declared,
  hours: { uren: Hours; rubrieken: Rubriek[] },
  trips: Trips,
  now: Date,
): string {
  const backup: Backup = {
    app: APP_ID,
    versie: 2,
    gemaakt: now.toISOString(),
    registraties: registrations,
    gedeclareerd: declared,
    rubrieken: hours.rubrieken,
    uren: hours.uren,
    ritten: trips,
  }
  return JSON.stringify(backup, null, 2)
}

/** Leest een backupbestand. Gooit een fout met een Nederlandse melding als het geen geldige backup is. */
export function parseBackup(text: string): {
  gemaakt: Date | null
  registraties: Registrations
  /** `null` als de backup geen gedeclareerde dagen bevat (gemaakt voor WoonWerk 1.10). */
  gedeclareerd: Declared | null
  /** `null` als de backup geen uren bevat (gemaakt voor WoonWerk 1.17). */
  uren: { uren: Hours; rubrieken: Rubriek[] } | null
  /** `null` als de backup geen ritomschrijvingen bevat (gemaakt voor WoonWerk 1.21). */
  ritten: Trips | null
} {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Dit bestand is geen backup van WoonWerk.')
  }
  const backup = data as Partial<Backup> | null
  if (!backup || backup.app !== APP_ID) throw new Error('Dit bestand is geen backup van WoonWerk.')
  // Versie 1 had één keuze per dag; parseRegistrations zet die om naar een lijst.
  if (backup.versie !== 1 && backup.versie !== 2) throw new Error('Deze backup is gemaakt met een onbekende versie van de app.')
  const registraties = parseRegistrations(backup.registraties)
  if (!registraties) throw new Error('Deze backup is beschadigd.')
  const gemaakt = backup.gemaakt ? new Date(backup.gemaakt) : null
  const gedeclareerd = parseDeclared(backup.gedeclareerd)
  const uren = parseHours(backup.uren)
  const rubrieken = parseRubrieken(backup.rubrieken)
  return {
    gemaakt: gemaakt && !isNaN(gemaakt.getTime()) ? gemaakt : null,
    registraties,
    gedeclareerd,
    uren: uren && rubrieken ? { uren, rubrieken } : null,
    ritten: parseTrips(backup.ritten),
  }
}

/** Wat er in een backup staat. */
export interface BackupGegevens {
  registrations: Registrations
  declared: Declared
  hours: Hours
  rubrieken: Rubriek[]
  trips: Trips
}

function dayCount(registrations: Registrations): string {
  const n = Object.keys(registrations).length
  return n === 1 ? '1 dag' : `${n} dagen`
}

/** Bijv. "120 dagen" of "120 dagen en 35 urenregels". */
export function contentCount(registrations: Registrations, hours: Hours | null): string {
  const n = hours ? lineCount(hours) : 0
  if (n === 0) return dayCount(registrations)
  return `${dayCount(registrations)} en ${n === 1 ? '1 urenregel' : `${n} urenregels`}`
}

/**
 * Het Client-ID van het Google Cloud-project WoonWerk (webclient met JavaScript-bron https://steenmetzg.github.io).
 * Niet geheim: het staat in elke webapp die Google gebruikt. Leeg: Google Drive is niet ingesteld.
 */
const CLIENT_ID = '234894331201-ca2h0etf17uq6oilnemmtu34vbe1m6kk.apps.googleusercontent.com'

export function googleClientId(): string {
  // In een test kan VITE_GOOGLE_CLIENT_ID het vervangen.
  const env: string | undefined = import.meta.env.VITE_GOOGLE_CLIENT_ID
  return env ?? CLIENT_ID
}

/**
 * Wat pwa-basis nodig heeft voor de backup en de automatische backup (F10, F11, F42): de naam van de app, de
 * bestandsnaam (2026-12-20-woonwerk.json), de map "WoonWerk backups" in Google Drive en wat er in de backup zit.
 */
export function backupConfig(g: BackupGegevens): BackupConfig {
  return {
    app: 'WoonWerk',
    bestand: 'woonwerk',
    voorvoegsel: voorvoegsel(),
    test: isTestVersion(),
    clientId: googleClientId(),
    maak: (nu) => createBackup(g.registrations, g.declared, { uren: g.hours, rubrieken: g.rubrieken }, g.trips, nu),
    inhoud: () => contentCount(g.registrations, g.hours),
  }
}

/** Leest een backupbestand voor Backup inlezen; `zetTerug` vervangt na bevestiging wat er in de backup staat. */
export function leesBackup(
  tekst: string,
  zetTerug: (b: ReturnType<typeof parseBackup>) => void,
): GelezenBackup & { metUren: boolean } {
  const b = parseBackup(tekst)
  return {
    gemaakt: b.gemaakt,
    inhoud: contentCount(b.registraties, b.uren?.uren ?? null),
    metUren: b.uren !== null,
    zetTerug: () => zetTerug(b),
  }
}
