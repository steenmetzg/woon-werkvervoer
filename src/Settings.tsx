import { useState } from 'react'
import { ArrowLeft, Clock, ClockPlus, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { backupConfig, leesBackup } from './backup'
import Amount from './Amount'
import {
  type AutoBackup,
  BackupInstellingen,
  ConfirmDialog,
  isGeinstalleerd,
  SpraakInstelling,
  vergeetLater,
  vraagWeerVanaf,
} from 'pwa-basis'
import type { Declared } from './declared'
import {
  DEFAULT_OMSCHRIJVING,
  DEFAULT_UREN,
  hoursText,
  linesWithRubriek,
  MAX_NAAM,
  MAX_OMSCHRIJVING,
  MAX_RUBRIEKEN,
  newRubriekId,
  UREN_KEUZES,
  type Hours,
  type Rubriek,
} from './hours'
import { voorvoegsel } from './storageKey'
import { MODE_INFO } from './modeInfo'
import { speechSupported } from './speech'
import { MODES, type Mode, type Registrations } from './storage'
import type { Trips } from './trips'

interface Props {
  autoBackup: AutoBackup
  registrations: Registrations
  declared: Declared
  enabledModes: Mode[]
  onChangeEnabledModes: (modes: Mode[]) => void
  speechEnabled: boolean
  onChangeSpeechEnabled: (on: boolean) => void
  hoursEnabled: boolean
  onChangeHoursEnabled: (on: boolean) => void
  hours: Hours
  rubrieken: Rubriek[]
  trips: Trips
  onChangeRubrieken: (rubrieken: Rubriek[]) => void
  /** Verwijdert een rubriek met al zijn uren. */
  onDeleteRubriek: (id: string) => void
  onRestore: (
    registrations: Registrations,
    declared: Declared | null,
    hours: { uren: Hours; rubrieken: Rubriek[] } | null,
    trips: Trips | null,
  ) => void
  onClose: () => void
}

type Message = { kind: 'ok' | 'error'; text: string }

/**
 * Naam van een rubriek, aan te passen; pas bij het verlaten van het veld wordt de nieuwe naam gecontroleerd.
 * Daaronder de standaardregel (F32): de omschrijving en het aantal uur van een nieuwe regel via het klokje met plusje.
 */
function RubriekRow({
  rubriek,
  onRename,
  onChangeStandaard,
  onDelete,
}: {
  rubriek: Rubriek
  onRename: (naam: string) => boolean
  onChangeStandaard: (change: Pick<Rubriek, 'standaardUren' | 'standaardOmschrijving'>) => void
  onDelete: () => void
}) {
  const [draft, setDraft] = useState(rubriek.naam)
  const uren = rubriek.standaardUren ?? DEFAULT_UREN
  return (
    <li className="rubriek">
      <div className="rubriek-naam">
        <input
          type="text"
          aria-label={`Naam van rubriek ${rubriek.naam}`}
          value={draft}
          maxLength={MAX_NAAM}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            if (!onRename(draft.trim())) setDraft(rubriek.naam)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
        <button type="button" className="icon-button" aria-label={`Rubriek ${rubriek.naam} verwijderen`} onClick={onDelete}>
          <Trash2 size={18} strokeWidth={1.75} aria-hidden />
        </button>
      </div>
      <div className="rubriek-standaard">
        <ClockPlus size={16} strokeWidth={1.75} aria-hidden />
        <input
          type="text"
          aria-label={`Standaardomschrijving van ${rubriek.naam}`}
          placeholder={DEFAULT_OMSCHRIJVING}
          maxLength={MAX_OMSCHRIJVING}
          value={rubriek.standaardOmschrijving ?? DEFAULT_OMSCHRIJVING}
          onChange={(e) => onChangeStandaard({ standaardOmschrijving: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
        {/* Net als bij een urenregel: het getal in beeld, de keuzelijst van de telefoon er onzichtbaar overheen. */}
        <span className="hour-amount">
          <Amount value={uren} className="amount-cells" />
          <select
            aria-label={`Standaard aantal uur van ${rubriek.naam}`}
            value={String(uren)}
            onChange={(e) => onChangeStandaard({ standaardUren: Number(e.target.value) })}
          >
            {UREN_KEUZES.map((value) => (
              <option key={value} value={String(value)}>
                {hoursText(value)}
              </option>
            ))}
          </select>
        </span>
      </div>
    </li>
  )
}

/** Een melding in de instellingen: wit met de blauwe streep links (rood bij een fout) en een kruisje. */
function Melding({ message, onClose }: { message: Message; onClose: () => void }) {
  return (
    <section className={message.kind === 'error' ? 'voice error setting-melding' : 'voice setting-melding'}>
      <p role="status">{message.text}</p>
      <button type="button" className="voice-close" aria-label="Melding sluiten" onClick={onClose}>
        <X size={18} strokeWidth={1.75} aria-hidden />
      </button>
    </section>
  )
}

export default function Settings({
  autoBackup,
  registrations,
  declared,
  enabledModes,
  onChangeEnabledModes,
  speechEnabled,
  onChangeSpeechEnabled,
  hoursEnabled,
  onChangeHoursEnabled,
  hours,
  rubrieken,
  trips,
  onChangeRubrieken,
  onDeleteRubriek,
  onRestore,
  onClose,
}: Props) {
  const [rubriekMessage, setRubriekMessage] = useState<Message | null>(null)
  // Een rubriek met uren die na bevestiging verwijderd wordt.
  const [confirmDelete, setConfirmDelete] = useState<{ rubriek: Rubriek; used: number } | null>(null)
  // Wat Backup inlezen vervangt: een backup van voor WoonWerk 1.17 heeft geen uren, dan blijven die staan.
  const [vervangt, setVervangt] = useState('al je huidige keuzes en uren')
  const [askAgain, setAskAgain] = useState(() => (isGeinstalleerd() ? null : vraagWeerVanaf(voorvoegsel(), new Date())))
  const [installMessage, setInstallMessage] = useState<string | null>(null)

  function toggleMode(mode: Mode) {
    const on = !enabledModes.includes(mode)
    onChangeEnabledModes(MODES.filter((m) => (m === mode ? on : enabledModes.includes(m))))
  }

  function renameRubriek(id: string, naam: string): boolean {
    const current = rubrieken.find((r) => r.id === id)
    if (!current || naam === current.naam) return true
    if (!naam) {
      setRubriekMessage({ kind: 'error', text: 'Een rubriek moet een naam hebben.' })
      return false
    }
    if (rubrieken.some((r) => r.id !== id && r.naam.toLowerCase() === naam.toLowerCase())) {
      setRubriekMessage({ kind: 'error', text: `Er is al een rubriek ${naam}.` })
      return false
    }
    onChangeRubrieken(rubrieken.map((r) => (r.id === id ? { ...r, naam } : r)))
    setRubriekMessage(null)
    return true
  }

  function deleteRubriek(rubriek: Rubriek) {
    const used = linesWithRubriek(hours, rubriek.id)
    // Heeft de rubriek uren, dan eerst vragen of die ook weg mogen (F32).
    if (used > 0) {
      setConfirmDelete({ rubriek, used })
      return
    }
    onDeleteRubriek(rubriek.id)
    setRubriekMessage(null)
  }

  function regels(n: number): string {
    return n === 1 ? '1 regel' : `${n} regels`
  }

  function addRubriek() {
    if (rubrieken.length >= MAX_RUBRIEKEN) return
    // Een nieuwe naam die nog niet bestaat: "Nieuwe rubriek", "Nieuwe rubriek 2", ...
    let naam = 'Nieuwe rubriek'
    for (let n = 2; rubrieken.some((r) => r.naam.toLowerCase() === naam.toLowerCase()); n++) naam = `Nieuwe rubriek ${n}`
    onChangeRubrieken([...rubrieken, { id: newRubriekId(), naam }])
    setRubriekMessage(null)
  }

  function handleShowInstallQuestion() {
    vergeetLater(voorvoegsel())
    setAskAgain(null)
    setInstallMessage('De vraag om de app op je telefoon te installeren staat onderaan in het startscherm als de app geïnstalleerd kan worden.')
  }

  return (
    <main className="app settings">
      <header className="settings-header">
        <button type="button" className="back-button" aria-label="Terug" onClick={onClose}>
          <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
        </button>
        <h1>Instellingen en backup</h1>
      </header>

      <section className="setting">
        <h2>Vervoervormen</h2>
        <p className="muted">Alleen de vormen die aan staan zie je in de week. Thuis staat altijd aan.</p>
        <div className="modes" role="group" aria-label="Vervoervormen">
          {MODES.map((mode) => {
            const { label, Icon } = MODE_INFO[mode]
            const on = enabledModes.includes(mode)
            return (
              <button
                key={mode}
                type="button"
                className={on ? 'mode selected' : 'mode'}
                aria-pressed={on}
                disabled={mode === 'thuis'}
                onClick={() => toggleMode(mode)}
              >
                <Icon size={20} strokeWidth={1.75} aria-hidden />
                <span>{label}</span>
              </button>
            )
          })}
        </div>
      </section>

      <section className="setting">
        <h2>Uren</h2>
        <p className="muted">Houd per dag je gewerkte uren per rubriek bij. Tik in de week op het klokje bij een dag.</p>
        <div className="modes single" role="group" aria-label="Uren">
          <button
            type="button"
            className={hoursEnabled ? 'mode selected' : 'mode'}
            aria-pressed={hoursEnabled}
            onClick={() => onChangeHoursEnabled(!hoursEnabled)}
          >
            <Clock size={20} strokeWidth={1.75} aria-hidden />
            <span>Uren</span>
          </button>
        </div>
        {hoursEnabled && (
          <>
            <h3 className="sub-heading">Rubrieken</h3>
            {rubrieken.length > 0 && (
              <ul className="rubrieken" aria-label="Rubrieken">
                {rubrieken.map((r) => (
                  <RubriekRow
                    // Met de naam in de sleutel begint het veld opnieuw als de naam van buitenaf verandert (bijv. backup).
                    key={`${r.id}-${r.naam}`}
                    rubriek={r}
                    onRename={(naam) => renameRubriek(r.id, naam)}
                    onChangeStandaard={(change) =>
                      onChangeRubrieken(rubrieken.map((x) => (x.id === r.id ? { ...x, ...change } : x)))
                    }
                    onDelete={() => deleteRubriek(r)}
                  />
                ))}
              </ul>
            )}
            {rubrieken.length < MAX_RUBRIEKEN ? (
              <button type="button" className="wide-button" onClick={addRubriek}>
                <Plus size={20} strokeWidth={1.75} aria-hidden />
                Rubriek toevoegen
              </button>
            ) : (
              <p className="muted">Je hebt het maximum van {MAX_RUBRIEKEN} rubrieken.</p>
            )}
            {confirmDelete && (
              <ConfirmDialog
                title="Deze rubriek bevat gegevens"
                text={`${confirmDelete.rubriek.naam} heeft ${regels(confirmDelete.used)} met uren. Rubriek en uren verwijderen? Dit kan niet ongedaan worden gemaakt.`}
                confirmLabel="Verwijderen"
                onCancel={() => setConfirmDelete(null)}
                onConfirm={() => {
                  const { rubriek, used } = confirmDelete
                  onDeleteRubriek(rubriek.id)
                  setRubriekMessage({ kind: 'ok', text: `${rubriek.naam} en ${regels(used)} met uren verwijderd.` })
                  setConfirmDelete(null)
                }}
              />
            )}
            {rubriekMessage && <Melding message={rubriekMessage} onClose={() => setRubriekMessage(null)} />}
          </>
        )}
      </section>

      {speechSupported() && (
        <section className="setting">
          <h2>Spraak</h2>
          <p className="muted">Met de microfoonknop onderaan het weekscherm spreek je een dag in. Werkt alleen met internet.</p>
          <SpraakInstelling aan={speechEnabled} onWijzig={onChangeSpeechEnabled} />
        </section>
      )}

      <section className="setting backup-onderdeel">
        <h2>Backup</h2>
        <BackupInstellingen
          c={backupConfig({ registrations, declared, hours, rubrieken, trips })}
          auto={autoBackup}
          lees={(tekst) => {
            const gelezen = leesBackup(tekst, (b) => onRestore(b.registraties, b.gedeclareerd, b.uren, b.ritten))
            setVervangt(gelezen.metUren ? 'al je huidige keuzes en uren' : 'al je huidige keuzes')
            return gelezen
          }}
          vervangt={vervangt}
        />
      </section>

      {(askAgain || installMessage) && (
        <section className="setting">
          <h2>App installeren</h2>
          {askAgain ? (
            <>
              <p className="muted">
                Je koos "Niet nu". De vraag om te installeren komt terug op{' '}
                {askAgain.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' })}.
              </p>
              <button type="button" className="wide-button" onClick={handleShowInstallQuestion}>
                <RotateCcw size={20} strokeWidth={1.75} aria-hidden />
                Vraag weer tonen
              </button>
            </>
          ) : (
            <p className="message" role="status">
              {installMessage}
            </p>
          )}
        </section>
      )}

      <p className="version">Versie: {__APP_VERSION__}</p>

    </main>
  )
}
