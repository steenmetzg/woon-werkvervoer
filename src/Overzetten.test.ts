import { afterEach, describe, expect, it } from 'vitest'
import { voorvoegsel, zetBackupmapOver, zetSleutelsOver } from './storageKey'
import { bewaardeMap, zetMap } from './test/indexedDb'

afterEach(() => {
  window.history.pushState({}, '', '/')
})

describe('pwa-basis: instellingen van vóór 1.28.0 blijven bewaard', () => {
  it('gebruikt woonwerk- en in de testversie woonwerk-test-', () => {
    expect(voorvoegsel()).toBe('woonwerk-')
    window.history.pushState({}, '', '/woon-werkvervoer/test/')
    expect(voorvoegsel()).toBe('woonwerk-test-')
  })

  it('zet een oude instelling één keer over en laat de oude staan voor een oudere versie', () => {
    localStorage.setItem('installatie-geteld', '1')
    localStorage.setItem('installatievraag-later', '1797000000000')
    zetSleutelsOver()
    expect(localStorage.getItem('woonwerk-installatie-geteld')).toBe('1')
    expect(localStorage.getItem('woonwerk-installatievraag-later')).toBe('1797000000000')
    expect(localStorage.getItem('installatie-geteld')).toBe('1')
  })

  it('overschrijft niets dat al onder de nieuwe naam staat', () => {
    localStorage.setItem('woonwerk-installatie-geteld', 'nieuw')
    localStorage.setItem('installatie-geteld', 'oud')
    zetSleutelsOver()
    expect(localStorage.getItem('woonwerk-installatie-geteld')).toBe('nieuw')
  })

  it('laat de gegevens van WoonWerk zelf onder hun eigen naam staan', () => {
    localStorage.setItem('vervoer-registraties', '{"2026-12-14":["fiets"]}')
    zetSleutelsOver()
    expect(localStorage.getItem('vervoer-registraties')).toBe('{"2026-12-14":["fiets"]}')
    expect(localStorage.getItem('woonwerk-vervoer-registraties')).toBeNull()
  })
  it('zet de automatische backup en de Drive-koppeling over, de testversie met zijn eigen keuze', () => {
    localStorage.setItem('autobackup', '{"soort":"drive","map":"m1"}')
    localStorage.setItem('autobackup-test', '{"soort":"telefoon"}')
    localStorage.setItem('drive-token', '{"token":"t","tot":1}')
    zetSleutelsOver()
    expect(localStorage.getItem('woonwerk-autobackup')).toBe('{"soort":"drive","map":"m1"}')
    expect(localStorage.getItem('woonwerk-drive-token')).toBe('{"token":"t","tot":1}')
    window.history.pushState({}, '', '/woon-werkvervoer/test/')
    zetSleutelsOver()
    expect(localStorage.getItem('woonwerk-test-autobackup')).toBe('{"soort":"telefoon"}')
    expect(localStorage.getItem('woonwerk-test-drive-token')).toBe('{"token":"t","tot":1}')
  })

  it('zet de gekozen backupmap over naar de plek van pwa-basis en laat de oude staan', async () => {
    const map = { name: 'Woon-werkvervoer' }
    zetMap(map, 'woon-werkvervoer')
    await zetBackupmapOver()
    expect(bewaardeMap('woonwerk-backupmap')).toBe(map)
    expect(bewaardeMap('woon-werkvervoer')).toBe(map)
  })

  it('overschrijft geen backupmap die al bij pwa-basis staat', async () => {
    const nieuw = { name: 'Nieuw' }
    zetMap({ name: 'Oud' }, 'woon-werkvervoer')
    zetMap(nieuw, 'woonwerk-backupmap')
    await zetBackupmapOver()
    expect(bewaardeMap('woonwerk-backupmap')).toBe(nieuw)
  })
})
