import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'pwa-basis/basis.css'
import './index.css'
import App from './App.tsx'
import { startMeten } from './meten'
import { zetSleutelsOver } from './storageKey'

zetSleutelsOver()
startMeten()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
