// Privacyverklaring (F43, AC83): een gewone webpagina naast de app, nodig om de app bij Google te publiceren.

import { readFileSync } from 'node:fs'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('AC83: privacyverklaring', () => {
  const html = readFileSync('public/privacy.html', 'utf8')

  it('noemt het recht drive.file, Limited Use en heeft een Engels deel', () => {
    expect(html).toContain('https://www.googleapis.com/auth/drive.file')
    expect(html).toContain('Limited Use')
    expect(html).toContain('id="english"')
    expect(html).toContain('WoonWerk backups')
  })

  it('de informatiepagina linkt ernaartoe', async () => {
    localStorage.clear()
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Informatie' }))
    expect(screen.getByRole('link', { name: 'privacyverklaring' })).toHaveAttribute('href', './privacy.html')
  })
})
