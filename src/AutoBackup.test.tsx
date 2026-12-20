// Automatische backup (F42, AC79 t/m AC82), naar het voorbeeld van Lijstjes.

import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { zetMap } from './test/indexedDb'
import { backupNodig, laatsteTekst, loadAuto as loadAutoBasis, vingerafdruk as vingerafdrukBasis } from 'pwa-basis'
import { backupConfig, type BackupGegevens } from './backup'
import { STORAGE_KEY } from './storage'


function fakeFolder(name: string, permission = 'granted') {
  const files: Record<string, string> = {}
  return {
    files,
    handle: {
      name,
      queryPermission: async () => permission,
      requestPermission: async () => permission,
      getFileHandle: async (fileName: string) => ({
        createWritable: async () => ({
          write: async (text: string) => {
            files[fileName] = text
          },
          close: async () => {},
        }),
      }),
    },
  }
}

/** Het venster van Google, nagebootst: geeft een token (of weigert) en onthoudt met welk recht en welke prompt. */
const gis = vi.hoisted(() => ({
  geef: true,
  vragen: [] as { scope: string; prompt?: string }[],
  ingetrokken: [] as string[],
}))

function installGoogle() {
  ;(window as unknown as { google: unknown }).google = {
    accounts: {
      oauth2: {
        initTokenClient: (o: { scope: string }) => {
          const client = {
            callback: (() => {}) as (r: unknown) => void,
            error_callback: (() => {}) as (r: unknown) => void,
            requestAccessToken: (r?: { prompt?: string }) => {
              gis.vragen.push({ scope: o.scope, prompt: r?.prompt })
              if (gis.geef) client.callback({ access_token: 'drive-token', expires_in: 3600 })
              else client.error_callback(new Error('popup_closed'))
            },
          }
          return client
        },
        revoke: (token: string) => gis.ingetrokken.push(token),
      },
    },
  }
}

/** Google Drive, nagebootst: een map, de bestanden erin, en welke verzoeken er kwamen. */
function fakeDrive(bestaand: string[] = [], mappen: string[] = []) {
  const files = bestaand.map((name, n) => ({ id: `oud${n}`, name, created: n }))
  /** De mappen WoonWerk backups in Drive (hun id). */
  const folders = [...mappen]
  const calls: string[] = []
  /** Wordt aangeroepen bij elk verzoek, om iets te laten gebeuren terwijl de backup bezig is. */
  const tijdens = { bijVerzoek: () => {} }
  let teller = 100
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET'
    calls.push(`${method} ${url.replace(/\?.*/, '')}`)
    tijdens.bijVerzoek()
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
    if (method === 'POST' && url.includes('/upload/')) {
      const name = /"name":"([^"]+)"/.exec(String(init.body))![1]
      files.push({ id: `f${teller}`, name, created: teller++ })
      return json({ id: `f${teller}` })
    }
    if (method === 'POST') {
      const id = folders.length === 0 ? 'map1' : `map${folders.length + 1}`
      folders.push(id)
      return json({ id })
    }
    if (method === 'DELETE') {
      const id = decodeURIComponent(url.split('/').pop()!)
      files.splice(
        files.findIndex((f) => f.id === id),
        1,
      )
      return new Response(null, { status: 204 })
    }
    if (url.includes('?q=') && decodeURIComponent(url).includes('vnd.google-apps.folder'))
      return json({ files: folders.map((id) => ({ id })) })
    if (url.includes('?q=')) return json({ files: [...files].sort((a, b) => b.created - a.created) })
    return json({ id: 'map1', trashed: false })
  })
  vi.stubGlobal('fetch', fetchMock)
  return { files, folders, calls, fetchMock, tijdens }
}

// De sleutels die pwa-basis gebruikt (vanaf 1.28.4; daarvoor zonder woonwerk-, één keer overgezet).
const autoKey = () => (window.location.pathname.includes('/test/') ? 'woonwerk-test-autobackup' : 'woonwerk-autobackup')
const DRIVE_TOKEN_KEY = 'woonwerk-drive-token'
const LEEG: BackupGegevens = { registrations: {}, declared: {}, hours: {}, rubrieken: [], trips: {} }
const loadAuto = () => loadAutoBasis(backupConfig(LEEG))
/** De vingerafdruk van de gegevens, zoals de automatische backup hem onthoudt. */
const vingerafdruk = (g: BackupGegevens) => vingerafdrukBasis(backupConfig(g).maak(new Date(0)))

const GEGEVENS = { 'vervoer-registraties': { '2026-12-07': ['fiets'] } }

/** De vingerafdruk van wat nu in de opslag staat, zoals de app hem berekent. */
function huidigeInhoud() {
  return vingerafdruk({
    registrations: { '2026-12-07': ['fiets'] },
    declared: {},
    hours: {},
    rubrieken: [{ id: 'r1', naam: 'Mijn 1e rubriek' }],
    trips: {},
  })
}

function zetAuto(s: object) {
  localStorage.setItem(autoKey(), JSON.stringify(s))
}

function geldigToken() {
  localStorage.setItem(DRIVE_TOKEN_KEY, JSON.stringify({ token: 'drive-token', tot: Date.now() + 3600_000 }))
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  // Woensdag 9 december 2026, 08:30.
  vi.setSystemTime(new Date(2026, 11, 9, 8, 30))
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client-id')
  gis.geef = true
  gis.vragen = []
  gis.ingetrokken = []
  installGoogle()
  localStorage.setItem(STORAGE_KEY, JSON.stringify(GEGEVENS['vervoer-registraties']))
  // Zo staat een rubriek vast, zodat de vingerafdruk in de tests voorspelbaar is.
  localStorage.setItem('uren-rubrieken', JSON.stringify([{ id: 'r1', naam: 'Mijn 1e rubriek' }]))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

async function openSettings(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Instellingen en backup' }))
}

describe('F42: wanneer de automatische backup nodig is', () => {
  it('hoogstens één keer per dag, alleen als hij aan staat en er iets veranderd is', () => {
    const now = new Date(2026, 11, 9, 8, 30)
    expect(backupNodig({}, now, 'a')).toBe(false)
    expect(backupNodig({ soort: 'drive' }, now, 'a')).toBe(true)
    expect(backupNodig({ soort: 'drive', laatste: new Date(2026, 11, 9, 0, 5).toISOString(), inhoud: 'x' }, now, 'a')).toBe(false)
    expect(backupNodig({ soort: 'telefoon', laatste: new Date(2026, 11, 8, 23, 59).toISOString(), inhoud: 'x' }, now, 'a')).toBe(true)
    expect(backupNodig({ soort: 'telefoon', laatste: new Date(2026, 11, 8, 23, 59).toISOString(), inhoud: 'a' }, now, 'a')).toBe(false)
    expect(laatsteTekst({ laatste: new Date(2026, 11, 8, 20, 15).toISOString(), waar: 'drive' }, now)).toBe(
      'gisteren om 20:15 in Google Drive',
    )
  })

  it('de vingerafdruk hangt niet af van het tijdstip, wel van de inhoud', () => {
    const g = { registrations: {}, declared: {}, hours: {}, rubrieken: [], trips: {} }
    expect(vingerafdruk(g)).toBe(vingerafdruk({ ...g }))
    expect(vingerafdruk({ ...g, registrations: { '2026-12-07': ['fiets' as const] } })).not.toBe(vingerafdruk(g))
  })
})

describe('AC79: automatische backup naar Google Drive', () => {
  it('aanzetten vraagt Google om alleen drive.file en zet meteen een backup in de map', async () => {
    const drive = fakeDrive()
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    expect(screen.getByRole('button', { name: 'Uit' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Google Drive' }))

    expect(gis.vragen).toEqual([{ scope: 'https://www.googleapis.com/auth/drive.file', prompt: 'consent' }])
    expect(await screen.findByText(/De eerste backup staat in de map "WoonWerk backups" in je Google Drive/)).toBeVisible()
    expect(drive.files.map((f) => f.name)).toEqual(['2026-12-09-woonwerk.json'])
    expect(screen.getByRole('button', { name: 'Google Drive' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('autobackup')).toHaveTextContent(
      'Elke dag maakt WoonWerk vanzelf een backup in de map "WoonWerk backups" in je Google Drive. De laatste 7 backups blijven bewaard. Laatste backup: vandaag om 08:30 in Google Drive.',
    )
    // Met Google Drive is er geen backupmap nodig.
    expect(screen.queryByRole('button', { name: 'Map kiezen' })).toBeNull()
    expect(loadAuto()).toMatchObject({ soort: 'drive', waar: 'drive', map: 'map1', inhoud: huidigeInhoud() })
  })

  it('maakt de volgende dag na een verandering vanzelf een backup en bewaart alleen de nieuwste 7', async () => {
    const oud = ['01', '02', '03', '04', '05', '06', '07', '08'].map((d) => `2026-12-${d}-woonwerk.json`)
    const drive = fakeDrive(oud)
    zetAuto({ soort: 'drive', laatste: new Date(2026, 11, 8, 9).toISOString(), map: 'map1', inhoud: 'iets-anders' })
    geldigToken()
    render(<App />)

    await waitFor(() => expect(drive.files).toHaveLength(7))
    expect(drive.files.map((f) => f.name)).toEqual([...oud.slice(2), '2026-12-09-woonwerk.json'])
    // Geen venster van Google: de toegang gold nog.
    expect(gis.vragen).toEqual([])
    await waitFor(() => expect(loadAuto().laatste).toBe(new Date(2026, 11, 9, 8, 30).toISOString()))

    // Dezelfde dag nog eens terug in de app: geen tweede backup.
    const voor = drive.calls.length
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    await act(async () => {})
    expect(drive.calls.length).toBe(voor)
  })

  it('zonder geldige toegang wacht hij op de eerste tik en vraagt dan Google opnieuw (zonder toestemmingsvraag)', async () => {
    const drive = fakeDrive()
    zetAuto({ soort: 'drive', laatste: new Date(2026, 11, 8, 9).toISOString(), map: 'map1' })
    const user = userEvent.setup()
    render(<App />)
    await act(async () => {})
    expect(drive.fetchMock).not.toHaveBeenCalled()

    await user.click(document.body)

    expect(gis.vragen).toEqual([{ scope: 'https://www.googleapis.com/auth/drive.file', prompt: '' }])
    await waitFor(() => expect(drive.files.map((f) => f.name)).toEqual(['2026-12-09-woonwerk.json']))
  })

  it('lukt het venster van Google niet, dan een melding op het weekscherm en geen nieuwe poging bij elke tik', async () => {
    fakeDrive()
    gis.geef = false
    zetAuto({ soort: 'drive' })
    const user = userEvent.setup()
    render(<App />)
    await user.click(document.body)
    const melding = await screen.findByRole('region', { name: 'Automatische backup' })
    expect(melding).toHaveTextContent('De dagelijkse backup in Google Drive is niet gelukt.')
    await user.click(document.body)
    expect(gis.vragen).toHaveLength(1)
    await user.click(within(melding).getByRole('button', { name: 'Melding sluiten' }))
    expect(screen.queryByRole('region', { name: 'Automatische backup' })).toBeNull()
  })

  it('uitzetten trekt de toegang tot Drive in', async () => {
    fakeDrive()
    zetAuto({ soort: 'drive', laatste: new Date().toISOString(), inhoud: huidigeInhoud() })
    geldigToken()
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    await user.click(screen.getByRole('button', { name: 'Uit' }))
    expect(screen.getByText('Automatische backup staat uit.')).toBeVisible()
    expect(gis.ingetrokken).toEqual(['drive-token'])
    expect(loadAuto().soort).toBeUndefined()
    expect(localStorage.getItem(DRIVE_TOKEN_KEY)).toBeNull()
  })
})

describe('AC79: nooit twee mappen WoonWerk backups (bugfix 1.27.1)', () => {
  it('terugkomen in de app terwijl de eerste backup bezig is, maakt geen tweede map', async () => {
    const drive = fakeDrive()
    // Het venster van Google sluit: de app komt weer in beeld terwijl de eerste backup al bezig is.
    let eenKeer = true
    drive.tijdens.bijVerzoek = () => {
      if (!eenKeer) return
      eenKeer = false
      document.dispatchEvent(new Event('visibilitychange'))
    }
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    await user.click(screen.getByRole('button', { name: 'Google Drive' }))
    expect(await screen.findByText(/De eerste backup staat in de map "WoonWerk backups"/)).toBeVisible()
    await act(async () => {})
    expect(drive.folders).toEqual(['map1'])
    expect(drive.files.map((f) => f.name)).toEqual(['2026-12-09-woonwerk.json'])
  })

  it('zonder onthouden map gebruikt hij een bestaande map WoonWerk backups', async () => {
    const drive = fakeDrive([], ['bestaand'])
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    await user.click(screen.getByRole('button', { name: 'Google Drive' }))
    expect(await screen.findByText(/De eerste backup staat in de map "WoonWerk backups"/)).toBeVisible()
    expect(drive.folders).toEqual(['bestaand'])
    expect(loadAuto().map).toBe('bestaand')
  })
})

describe('AC79: Nu backup maken met Google Drive', () => {
  it('zet de backup met de tijd erbij in de map in Drive', async () => {
    const drive = fakeDrive()
    zetAuto({ soort: 'drive', laatste: new Date().toISOString(), map: 'map1', inhoud: huidigeInhoud() })
    geldigToken()
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    await user.click(screen.getByRole('button', { name: 'Nu backup maken' }))
    expect(
      await screen.findByText(
        'Backup opgeslagen als 2026-12-09-0830-woonwerk.json in de map "WoonWerk backups" in je Google Drive.',
      ),
    ).toBeVisible()
    expect(drive.files.map((f) => f.name)).toEqual(['2026-12-09-0830-woonwerk.json'])
    expect(screen.getByTestId('autobackup')).toHaveTextContent('Laatste backup: vandaag om 08:30 in Google Drive.')
  })

  it('Laatste backup is de nieuwste, automatisch of zelf gemaakt', () => {
    const now = new Date(2026, 11, 9, 12, 0)
    const s = {
      laatste: new Date(2026, 11, 9, 8, 30).toISOString(),
      waar: 'drive',
      zelf: { tijd: new Date(2026, 11, 9, 11, 16).toISOString(), waar: 'drive' },
    }
    expect(laatsteTekst(s, now)).toBe('vandaag om 11:16 in Google Drive')
    expect(laatsteTekst({ ...s, zelf: { tijd: new Date(2026, 11, 8, 9).toISOString(), waar: 'Downloads' } }, now)).toBe(
      'vandaag om 08:30 in Google Drive',
    )
  })
})

describe('AC80: automatische backup op de telefoon', () => {
  it('met een backupmap zet hij de backup bij het openen stil in de map', async () => {
    const folder = fakeFolder('Backups')
    zetMap(folder.handle)
    zetAuto({ soort: 'telefoon' })
    render(<App />)
    await waitFor(() => expect(Object.keys(folder.files)).toEqual(['2026-12-09-woonwerk.json']))
    expect(JSON.parse(folder.files['2026-12-09-woonwerk.json']).registraties).toEqual({ '2026-12-07': ['fiets'] })
    await waitFor(() => expect(loadAuto().waar).toBe('Backups'))
  })

  it('zonder toestemming gaat hij pas bij de eerste tik naar Downloads, met een melding', async () => {
    zetMap(fakeFolder('Backups', 'prompt').handle)
    const createObjectURL = vi.fn(() => 'blob:backup')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
    zetAuto({ soort: 'telefoon' })
    const user = userEvent.setup()
    render(<App />)
    await act(async () => {})
    expect(createObjectURL).not.toHaveBeenCalled()

    await user.click(document.body)

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledOnce())
    expect(await screen.findByText('De dagelijkse backup staat als 2026-12-09-woonwerk.json in Downloads.')).toBeVisible()
    expect(loadAuto().waar).toBe('Downloads')
  })

  it('aanzetten maakt meteen een backup en toont waar die staat', async () => {
    const folder = fakeFolder('Backups')
    zetMap(folder.handle)
    // Deze browser kan een map onthouden.
    vi.stubGlobal('showDirectoryPicker', vi.fn())
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    await user.click(screen.getByRole('button', { name: 'Telefoon' }))
    expect(
      await screen.findByText(
        'Automatische backup staat aan. De eerste backup staat als 2026-12-09-woonwerk.json in de map "Backups".',
      ),
    ).toBeVisible()
    expect(Object.keys(folder.files)).toEqual(['2026-12-09-woonwerk.json'])
    expect(screen.getByTestId('autobackup')).toHaveTextContent(
      'Elke dag maakt WoonWerk vanzelf een backup in de backupmap "Backups" (hieronder). Lukt dat niet, dan gaat hij naar Downloads. Laatste backup: vandaag om 08:30 in de map "Backups".',
    )
    expect(screen.getByTestId('backupmap')).toHaveTextContent(
      'Map: Backups. Hier staan je automatische backups en de backups die je zelf maakt.',
    )
  })
})

describe('AC81: alleen een backup als er iets veranderd is', () => {
  it('zonder verandering geen backup op een nieuwe dag, na een verandering de volgende keer wel', async () => {
    const drive = fakeDrive()
    const gisteren = new Date(2026, 11, 8, 9).toISOString()
    zetAuto({ soort: 'drive', laatste: gisteren, waar: 'drive', map: 'map1', inhoud: huidigeInhoud() })
    const user = userEvent.setup()
    render(<App />)
    await user.click(document.body)
    await act(async () => {})
    // Niets veranderd: geen backup en ook geen venster van Google.
    expect(drive.fetchMock).not.toHaveBeenCalled()
    expect(gis.vragen).toEqual([])
    expect(loadAuto().laatste).toBe(gisteren)
    await openSettings(user)
    expect(screen.getByTestId('autobackup')).toHaveTextContent('Laatste backup: gisteren om 09:00 in Google Drive.')
    await user.click(screen.getByRole('button', { name: 'Terug' }))

    // Eén verandering: woensdag op Fiets.
    await user.click(within(screen.getByRole('group', { name: /Vervoer op woensdag/ })).getByRole('button', { name: 'Fiets' }))
    geldigToken()
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    await waitFor(() => expect(drive.files.map((f) => f.name)).toEqual(['2026-12-09-woonwerk.json']))
    await waitFor(() => expect(loadAuto().inhoud).not.toBe(huidigeInhoud()))
  })
})

describe('AC82: zonder automatische backup gebeurt er niets', () => {
  it('toont de tekst van Uit en de backupmap', async () => {
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    expect(screen.getByTestId('autobackup')).toHaveTextContent(
      'WoonWerk maakt geen automatische backup. Je moet zelf een backup maken met Nu backup maken (hieronder). Kies Google Drive of Telefoon om elke dag vanzelf een backup te maken.',
    )
  })

  it('maakt geen backup en vraagt Google niets', async () => {
    const drive = fakeDrive()
    const user = userEvent.setup()
    render(<App />)
    await user.click(document.body)
    await act(async () => {})
    expect(drive.fetchMock).not.toHaveBeenCalled()
    expect(gis.vragen).toEqual([])
  })

  it('zonder Client-ID is er geen knop Google Drive, alleen Uit en Telefoon (pwa-basis)', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '')
    fakeDrive()
    const user = userEvent.setup()
    render(<App />)
    await openSettings(user)
    expect(screen.queryByRole('button', { name: 'Google Drive' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Uit' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Telefoon' })).toBeInTheDocument()
    expect(gis.vragen).toEqual([])
  })

  it('de testversie onthoudt zijn eigen keuze', () => {
    expect(backupConfig(LEEG).voorvoegsel).toBe('woonwerk-')
    window.history.pushState({}, '', '/woon-werkvervoer/test/')
    expect(backupConfig(LEEG).voorvoegsel).toBe('woonwerk-test-')
    window.history.pushState({}, '', '/')
  })
})
