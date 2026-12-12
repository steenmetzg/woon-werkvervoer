import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { ArrowLeft, CircleOff, Clock, ClockPlus, Cloud, Download, FolderOpen, Mic, Plus, RotateCcw, Smartphone, Trash2, Upload, X } from 'lucide-react'
import { laatsteTekst, type AutoBackup, type AutoSoort } from './autoBackup'
import { BEWAAR, driveMap } from './drive'
import { backupFileName, createBackup, parseBackup } from './backup'
import Amount from './Amount'
import ConfirmDialog from './ConfirmDialog'
import {
  canChooseFolder,
  canPickFileInFolder,
  chooseFolder,
  downloadFile,
  ensureWriteAccess,
  isAbortError,
  pickFileInFolder,
  withTimeout,
  writeFileToFolder,
} from './files'
import type { Declared } from './declared'
import { loadStoredFolder, storeFolder } from './folderStore'
import {
  DEFAULT_OMSCHRIJVING,
  DEFAULT_UREN,
  hoursText,
  lineCount,
  linesWithRubriek,
  MAX_NAAM,
  MAX_OMSCHRIJVING,
  MAX_RUBRIEKEN,
  newRubriekId,
  UREN_KEUZES,
  type Hours,
  type Rubriek,
} from './hours'
import { askAgainFrom, forgetLater, isInstalledApp } from './installPrompt'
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

function dayCount(registrations: Registrations): string {
  const n = Object.keys(registrations).length
  return n === 1 ? '1 dag' : `${n} dagen`
}

/** Bijv. "120 dagen" of "120 dagen en 35 urenregels". */
function contentCount(registrations: Registrations, hours: Hours | null): string {
  const n = hours ? lineCount(hours) : 0
  if (n === 0) return dayCount(registrations)
  return `${dayCount(registrations)} en ${n === 1 ? '1 urenregel' : `${n} urenregels`}`
}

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

/** Zo lang wachten we op de map voordat de backup naar Downloads gaat. */
const FOLDER_TIMEOUT_MS = 5000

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
  // Een gekozen backup die na bevestiging wordt ingelezen.
  const [pendingRestore, setPendingRestore] = useState<{ result: ReturnType<typeof parseBackup>; when: string } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<{ rubriek: Rubriek; used: number } | null>(null)
  const [folder, setFolder] = useState<FileSystemDirectoryHandle | null>(null)
  const [message, setMessage] = useState<Message | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [autoMessage, setAutoMessage] = useState<Message | null>(null)
  const [autoBezig, setAutoBezig] = useState(false)
  const [askAgain, setAskAgain] = useState(() => (isInstalledApp() ? null : askAgainFrom(new Date())))
  const [installMessage, setInstallMessage] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    loadStoredFolder().then((stored) => {
      if (active) setFolder(stored)
    })
    return () => {
      active = false
    }
  }, [])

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

  async function handleChooseFolder() {
    try {
      const chosen = await chooseFolder()
      await storeFolder(chosen)
      setFolder(chosen)
      setMessage({ kind: 'ok', text: `Backups worden opgeslagen in de map "${chosen.name}".` })
    } catch (error) {
      if (!isAbortError(error)) setMessage({ kind: 'error', text: 'Deze map kan niet worden gebruikt. Kies een andere map.' })
    }
  }

  async function handleBackup() {
    // Met de automatische backup in Google Drive gaat ook deze backup daarheen (F42).
    if (autoBackup.staat.soort === 'drive') {
      setMessage({ kind: 'ok', text: 'Backup maken…' })
      setMessage(await autoBackup.nuNaarDrive())
      return
    }
    const now = new Date()
    const name = backupFileName(now)
    const text = createBackup(registrations, declared, { uren: hours, rubrieken }, trips, now)
    const count = contentCount(registrations, hours)
    if (folder) {
      setMessage({ kind: 'ok', text: 'Backup maken…' })
      // Lukt opslaan in de map niet, of antwoordt de telefoon niet, dan gaat de backup naar Downloads (F11).
      let saved: boolean | null
      try {
        saved = await withTimeout(
          (async () => {
            if (!(await ensureWriteAccess(folder))) return false
            await writeFileToFolder(folder, name, text)
            return true
          })(),
          FOLDER_TIMEOUT_MS,
        )
      } catch {
        saved = false
      }
      if (saved) {
        autoBackup.zelfGemaakt(folder.name)
        setMessage({ kind: 'ok', text: `Backup van ${count} opgeslagen als ${name} in de map "${folder.name}".` })
        return
      }
      downloadFile(name, text)
      autoBackup.zelfGemaakt('Downloads')
      setMessage({
        kind: 'error',
        text: `Opslaan in de map "${folder.name}" lukte niet. De backup van ${count} staat als ${name} in Downloads. Kies de map opnieuw met Map kiezen.`,
      })
      return
    }
    downloadFile(name, text)
    autoBackup.zelfGemaakt('Downloads')
    setMessage({ kind: 'ok', text: `Backup van ${count} opgeslagen als ${name} in Downloads.` })
  }

  async function restoreFrom(file: File) {
    let result: ReturnType<typeof parseBackup>
    try {
      result = parseBackup(await file.text())
    } catch (error) {
      setMessage({ kind: 'error', text: (error as Error).message })
      return
    }
    const when = result.gemaakt
      ? ` van ${result.gemaakt.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}`
      : ''
    setMessage(null)
    setPendingRestore({ result, when })
  }

  function confirmRestore() {
    if (!pendingRestore) return
    const { result } = pendingRestore
    onRestore(result.registraties, result.gedeclareerd, result.uren, result.ritten)
    setMessage({ kind: 'ok', text: `Backup ingelezen: ${contentCount(result.registraties, result.uren?.uren ?? null)}.` })
    setPendingRestore(null)
  }

  async function handleRestore() {
    if (!canPickFileInFolder()) {
      fileInput.current?.click()
      return
    }
    try {
      // Met Google Drive begint de kiezer niet in de backupmap; daar kies je zelf Drive (F42).
      await restoreFrom(await pickFileInFolder(autoBackup.staat.soort === 'drive' ? null : folder))
    } catch (error) {
      if (!isAbortError(error)) setMessage({ kind: 'error', text: 'Het bestand kan niet worden geopend.' })
    }
  }

  async function kiesAuto(soort: AutoSoort | null) {
    if (autoBezig || (autoBackup.staat.soort ?? null) === soort) return
    setAutoBezig(true)
    setAutoMessage(soort ? { kind: 'ok', text: 'Backup maken…' } : null)
    try {
      setAutoMessage(await autoBackup.kies(soort))
    } finally {
      setAutoBezig(false)
    }
  }

  const autoSoort = autoBackup.staat.soort
  const laatste = autoSoort ? laatsteTekst(autoBackup.staat) : null
  const autoUitleg =
    autoSoort === 'drive'
      ? `Elke dag maakt WoonWerk vanzelf een backup in de map "${driveMap()}" in je Google Drive. De laatste ${BEWAAR} backups blijven bewaard.`
      : autoSoort === 'telefoon'
        ? folder
          ? `Elke dag maakt WoonWerk vanzelf een backup in de backupmap "${folder.name}" (hieronder). Lukt dat niet, dan gaat hij naar Downloads.`
          : 'Elke dag maakt WoonWerk vanzelf een backup in Downloads, want er is nog geen backupmap gekozen (hieronder).'
        : 'WoonWerk maakt geen automatische backup. Je moet zelf een backup maken met Nu backup maken (hieronder). Kies Google Drive of Telefoon om elke dag vanzelf een backup te maken.'
  // De backupmap is voor Nu backup maken, en met Telefoon ook voor de automatische backups (F10, F42).
  const mapUitleg = folder
    ? autoSoort === 'telefoon'
      ? `Map: ${folder.name}. Hier staan je automatische backups en de backups die je zelf maakt.`
      : `Map: ${folder.name}. Hier staan de backups die je zelf maakt.`
    : 'Nog geen map gekozen. Backups gaan dan naar Downloads.'

  function handleShowInstallQuestion() {
    forgetLater()
    setAskAgain(null)
    setInstallMessage('De vraag om de app op je telefoon te installeren staat onderaan in het startscherm als de app geïnstalleerd kan worden.')
  }

  function handleFileInput(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) void restoreFrom(file)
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
          <div className="modes single" role="group" aria-label="Spraak">
            <button
              type="button"
              className={speechEnabled ? 'mode selected' : 'mode'}
              aria-pressed={speechEnabled}
              onClick={() => onChangeSpeechEnabled(!speechEnabled)}
            >
              <Mic size={20} strokeWidth={1.75} aria-hidden />
              <span>Microfoon</span>
            </button>
          </div>
        </section>
      )}

      <section className="setting backup-onderdeel">
        <h2>Backup</h2>
        <h3 className="backup-kop">Automatische backup</h3>
        <div className="modes" role="group" aria-label="Automatische backup">
          {(
            [
              [null, 'Uit', CircleOff],
              ['drive', 'Google Drive', Cloud],
              ['telefoon', 'Telefoon', Smartphone],
            ] as const
          ).map(([soort, naam, Icon]) => {
            const gekozen = (autoSoort ?? null) === soort
            return (
              <button
                key={naam}
                type="button"
                className={gekozen ? 'mode selected' : 'mode'}
                aria-pressed={gekozen}
                disabled={autoBezig}
                onClick={() => void kiesAuto(soort)}
              >
                <Icon size={20} strokeWidth={1.75} aria-hidden />
                <span>{naam}</span>
              </button>
            )
          })}
        </div>
        <p className="muted auto-uitleg" data-testid="autobackup">
          {autoUitleg}
          {laatste && ` Laatste backup: ${laatste}.`}
        </p>
        {autoMessage && <Melding message={autoMessage} onClose={() => setAutoMessage(null)} />}
        {/* Met Google Drive is een backupmap niet nodig: ook Nu backup maken gaat naar Drive (F42). */}
        {autoSoort !== 'drive' && (
          <>
            <h3 className="backup-kop">Backupmap</h3>
            {canChooseFolder() ? (
              <>
                <p className="muted" data-testid="backupmap">
                  {mapUitleg}
                </p>
                <button type="button" className="wide-button" onClick={handleChooseFolder}>
                  <FolderOpen size={20} strokeWidth={1.75} aria-hidden />
                  {folder ? 'Andere map kiezen' : 'Map kiezen'}
                </button>
              </>
            ) : (
              <p className="muted">
                Deze browser kan geen map onthouden. Backups gaan naar Downloads en bij inlezen kies je zelf het bestand.
              </p>
            )}
          </>
        )}
        <h3 className="backup-kop">Zelf een backup maken of terugzetten</h3>
        <div className="backup-buttons">
          <button type="button" className="wide-button" onClick={handleBackup}>
            <Download size={20} strokeWidth={1.75} aria-hidden />
            Nu backup maken
          </button>
          <button type="button" className="wide-button" onClick={handleRestore}>
            <Upload size={20} strokeWidth={1.75} aria-hidden />
            Backup inlezen
          </button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          aria-label="Backupbestand"
          hidden
          onChange={handleFileInput}
        />
        {pendingRestore && (
          <ConfirmDialog
            title="Backup inlezen?"
            text={`Backup${pendingRestore.when} met ${contentCount(pendingRestore.result.registraties, pendingRestore.result.uren?.uren ?? null)} inlezen? Dit vervangt al je huidige keuzes${pendingRestore.result.uren ? ' en uren' : ''}.`}
            confirmLabel="Inlezen"
            onCancel={() => setPendingRestore(null)}
            onConfirm={confirmRestore}
          />
        )}
        {message && <Melding message={message} onClose={() => setMessage(null)} />}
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
