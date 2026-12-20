import { fireEvent, render, screen } from '@testing-library/react'
import { teMelden } from 'pwa-basis'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { laatsteVersieKey } from './newVersion'
import { RELEASE_TEKSTEN } from './releaseTekst'
import { STORAGE_KEY } from './storage'
import { zetSleutelsOver } from './storageKey'
import pkg from '../package.json'

vi.mock('./folderStore', () => ({
  loadStoredFolder: async () => null,
  storeFolder: async () => {},
}))

const VERSIE = pkg.version
const RELEASE = VERSIE.split('.').slice(0, 2).join('.')

function melding() {
  return screen.queryByRole('region', { name: 'Nieuwe versie' })
}

// Een tekst voor de release van deze versie, zodat de melding er is (de echte tekst mag leeg zijn).
const echteTekst = RELEASE_TEKSTEN.releases[RELEASE]
function metTekst(tekst = 'Nieuw: uren met het [klokplus].') {
  RELEASE_TEKSTEN.releases[RELEASE] = tekst
}

afterEach(() => {
  RELEASE_TEKSTEN.releases[RELEASE] = echteTekst
  window.history.pushState({}, '', '/')
})

describe('AC76: melding na een nieuwe versie', () => {
  it('toont titel met versienummer en de tekst met het icoon, en blijft weg na sluiten', () => {
    metTekst()
    localStorage.setItem(laatsteVersieKey(), '1.27.1')
    const { unmount } = render(<App />)
    expect(melding()).toHaveTextContent(`Nieuwe versie geïnstalleerd (v${VERSIE})`)
    expect(screen.getByRole('img', { name: 'klokje met plusje' })).toBeInTheDocument()
    expect(melding()).not.toHaveTextContent('[')
    fireEvent.click(screen.getByRole('button', { name: 'Melding nieuwe versie sluiten' }))
    expect(melding()).toBeNull()
    expect(localStorage.getItem(laatsteVersieKey())).toBe(VERSIE)
    unmount()
    render(<App />)
    expect(melding()).toBeNull()
  })

  it('komt terug als je de app sluit zonder de melding te sluiten', () => {
    metTekst()
    localStorage.setItem(laatsteVersieKey(), '1.25.0')
    const { unmount } = render(<App />)
    expect(melding()).not.toBeNull()
    unmount()
    render(<App />)
    expect(melding()).not.toBeNull()
  })

  it('verschijnt ook bij wie de app al gebruikte voordat er een melding was', () => {
    metTekst()
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ '2026-10-20': ['fiets'] }))
    render(<App />)
    expect(melding()).not.toBeNull()
  })

  it('kent de laatst geopende versie van vóór pwa-basis (1.28.0)', () => {
    metTekst()
    localStorage.setItem('laatst-geopende-versie', VERSIE)
    zetSleutelsOver()
    render(<App />)
    expect(melding()).toBeNull()
  })
})

describe('AC77: geen melding bij een nieuwe installatie', () => {
  it('toont niets de eerste keer en ook niet daarna', () => {
    metTekst()
    const { unmount } = render(<App />)
    expect(melding()).toBeNull()
    expect(localStorage.getItem(laatsteVersieKey())).toBe(VERSIE)
    unmount()
    render(<App />)
    expect(melding()).toBeNull()
  })
})

describe('AC78: releasetekst per release, extra tekst per versie', () => {
  it('heeft een (eventueel lege) tekst voor de release van de huidige versie', () => {
    expect(RELEASE_TEKSTEN.releases).toHaveProperty([RELEASE])
  })

  it('geen tekst: geen melding', () => {
    metTekst('')
    localStorage.setItem(laatsteVersieKey(), '1.27.1')
    render(<App />)
    if (!RELEASE_TEKSTEN.versies?.[VERSIE]) expect(melding()).toBeNull()
  })

  it('wie releases oversloeg, ziet de teksten van alle gemiste releases, de nieuwste eerst', () => {
    const teksten = { releases: { '1.28': 'C', '1.27': 'B', '1.26': 'A', '1.25': 'oud' }, versies: { '1.27.1': 'x' } }
    expect(teMelden('1.28.3', '1.25.4', teksten)).toEqual([
      { release: '1.28', tekst: 'C', extra: undefined },
      { release: '1.27', tekst: 'B', extra: undefined },
      { release: '1.26', tekst: 'A', extra: undefined },
    ])
  })

  it('toont "Nieuw in x.y" boven elke tekst als er meer releases zijn', () => {
    metTekst('Nieuw in deze release.')
    localStorage.setItem(laatsteVersieKey(), '1.25.0')
    render(<App />)
    expect(screen.getByRole('heading', { name: `Nieuw in ${RELEASE}` })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Nieuw in 1.27' })).toBeInTheDocument()
  })
})

describe('AC76: testversie apart', () => {
  it('onthoudt het sluiten in de testversie los van de echte app', () => {
    metTekst()
    localStorage.setItem('woonwerk-laatst-geopende-versie', '1.25.0')
    window.history.pushState({}, '', '/woon-werkvervoer/test/')
    localStorage.setItem(laatsteVersieKey(), '1.25.0')
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Melding nieuwe versie sluiten' }))
    expect(localStorage.getItem('woonwerk-test-laatst-geopende-versie')).toBe(VERSIE)
    expect(localStorage.getItem('woonwerk-laatst-geopende-versie')).toBe('1.25.0')
  })
})
