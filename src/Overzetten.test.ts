import { afterEach, describe, expect, it } from 'vitest'
import { voorvoegsel, zetSleutelsOver } from './storageKey'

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
})
