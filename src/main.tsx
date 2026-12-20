import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'pwa-basis/basis.css'
import './index.css'
import App from './App.tsx'
import { startMeten } from './meten'
import { zetBackupmapOver, zetSleutelsOver } from './storageKey'

// Instellingen van vóór pwa-basis (1.28) één keer overzetten, ook de backupmap, vóór de automatische backup start.
zetSleutelsOver()
startMeten()

void zetBackupmapOver().then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)
