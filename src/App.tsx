import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from 'react'
import { Check, ChevronLeft, ChevronRight, Clock, Info as InfoIcon, Mic, PenLine, Settings as SettingsIcon, Share, Undo2, X } from 'lucide-react'
import { dateKey, longLabel, mondayOf, shortLabel, addDays, weekLabel, workdays } from './dates'
import BadgeIcon from './BadgeIcon'
import DayHours from './DayHours'
import {
  formatHours,
  loadHours,
  loadHoursEnabled,
  loadRubrieken,
  rubriekNaam,
  saveHours,
  saveHoursEnabled,
  saveRubrieken,
  sumHours,
  type HourLine,
  type Hours,
  type Rubriek,
  withoutRubriek,
} from './hours'
import HoursOverview from './HoursOverview'
import { isDeclaredMode, loadDeclared, saveDeclared, type Declared } from './declared'
import { useInstallPrompt } from './installPrompt'
import Info from './Info'
import NewVersion from './NewVersion'
import { useAutoBackup, type AutoMelding } from './autoBackup'
import { markVersionSeen, versionToAnnounce } from './newVersion'
import { overviewTelling, tel } from './meten'
import Overview from './Overview'
import { dueReminders } from './reminders'
import { MODE_INFO } from './modeInfo'
import TripDialog from './TripDialog'
import { loadTrips, modesText, saveTrips, travelModes, type Trips } from './trips'
import Settings from './Settings'
import {
  confirmation,
  gotoConfirmation,
  hoursConfirmation,
  loadSpeechEnabled,
  parseHoursLine,
  parseVoiceCommand,
  saveSpeechEnabled,
  speechSupported,
  useSpeech,
} from './speech'
import {
  loadEnabledModes,
  loadRegistrations,
  saveEnabledModes,
  saveRegistrations,
  toggleMode,
  type Mode,
  type Registrations,
} from './storage'

// In de vaste volgorde Thuis, Trein, Fiets, Auto, Vrij. Zonder vinkje krijgt het icoon een euroteken.
const OVERVIEWS = {
  thuis: { title: 'Overzicht thuiswerkvergoeding', check: false },
  trein: { title: 'Overzicht treinvergoeding', check: false },
  fiets: { title: 'Overzicht fietsdagen', check: true },
  auto: { title: 'Overzicht kilometervergoeding', check: false },
  vrij: { title: 'Overzicht vrije dagen', check: true },
} as const

const SWIPE_MIN_DISTANCE = 50
// Pas na zoveel pixels beslissen we of de vinger horizontaal (week volgt de vinger) of verticaal (scrollen) beweegt.
const SWIPE_LOCK_DISTANCE = 10
// Duur van het schuiven naar een andere week, in milliseconden (zelfde waarde als in index.css).
const SLIDE_MS = 250
// Zo lang blijft een melding van de spraakbediening staan, in seconden.
const VOICE_MESSAGE_SECONDS = 8

// "Minder beweging" in de telefoon: dan wisselt de week direct, zonder schuiven.
function prefersReducedMotion() {
  return typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export default function App() {
  const [today, setToday] = useState(() => new Date())
  const thisMonday = mondayOf(today)
  const [monday, setMonday] = useState(thisMonday)
  // Weekwissel als een strook met drie weken naast elkaar (vorige, deze, volgende).
  // dragX: hoe ver de strook tijdens het swipen met de vinger is meegeschoven.
  // slide: de week waar de strook naartoe schuift; als hij er is, wordt dat de getoonde week.
  // settling: de strook schuift terug na een te korte swipe.
  const [dragX, setDragX] = useState(0)
  const [slide, setSlide] = useState<{ target: Date; dir: 1 | -1 } | null>(null)
  const [settling, setSettling] = useState(false)
  const [registrations, setRegistrations] = useState<Registrations>(loadRegistrations)
  const [enabledModes, setEnabledModes] = useState<Mode[]>(loadEnabledModes)
  const [declared, setDeclared] = useState<Declared>(loadDeclared)
  const [screen, setScreen] = useState<'week' | 'settings' | 'info' | 'uren' | 'dag' | keyof typeof OVERVIEWS>('week')
  // Urenregistratie (F32 t/m F35).
  const [hours, setHours] = useState<Hours>(loadHours)
  const [rubrieken, setRubrieken] = useState<Rubriek[]>(loadRubrieken)
  const [hoursEnabled, setHoursEnabled] = useState(loadHoursEnabled)

  // Gebruik meten (F39): elk geopend overzicht telt één keer.
  useEffect(() => {
    const telling = overviewTelling(screen)
    if (telling) tel(telling)
  }, [screen])
  // De dag waarvan het scherm Uren open staat.
  const [hoursDay, setHoursDay] = useState<Date>(today)
  // Ritomschrijving per dag (F37) en de dag waarvan het invulvenster open staat.
  const [trips, setTrips] = useState<Trips>(loadTrips)
  const [editingTrip, setEditingTrip] = useState<string | null>(null)
  const installPrompt = useInstallPrompt()
  // Automatische backup (F42), met een melding op het weekscherm als dat nodig is.
  const [autoMelding, setAutoMelding] = useState<AutoMelding | null>(null)
  const backupGegevens = useMemo(
    () => ({ registrations, declared, hours, rubrieken, trips }),
    [registrations, declared, hours, rubrieken, trips],
  )
  const autoBackup = useAutoBackup(backupGegevens, useCallback((m: AutoMelding) => setAutoMelding(m), []))
  // Melding na het bijwerken van de app (F41). Bij de eerste keer openen is er niets te melden.
  const [newVersion, setNewVersion] = useState(() => versionToAnnounce(__APP_VERSION__))
  // Op een iPhone of iPad: de uitleg na "Hoe?" (F18).
  const [installHow, setInstallHow] = useState(false)
  // Spraakbediening (F29, F30).
  const [speechEnabled, setSpeechEnabled] = useState(loadSpeechEnabled)
  const [voiceMessage, setVoiceMessage] = useState<{
    kind: 'ok' | 'error'
    text: string
    undo?: () => void
  } | null>(null)
  // De rubriek waarvoor op het scherm Uren wordt ingesproken (F36).
  const [voiceRubriek, setVoiceRubriek] = useState<string | null>(null)
  const speech = useSpeech(handleHeard, (text) => setVoiceMessage({ kind: 'error', text }))
  const showMic = speechEnabled && speechSupported()

  useEffect(() => {
    if (newVersion === null) markVersionSeen(__APP_VERSION__)
  }, [newVersion])

  useEffect(() => {
    saveRegistrations(registrations)
  }, [registrations])

  useEffect(() => {
    saveEnabledModes(enabledModes)
  }, [enabledModes])

  useEffect(() => {
    saveDeclared(declared)
  }, [declared])

  useEffect(() => {
    saveSpeechEnabled(speechEnabled)
  }, [speechEnabled])

  useEffect(() => {
    saveHours(hours)
  }, [hours])

  useEffect(() => {
    saveTrips(trips)
  }, [trips])

  useEffect(() => {
    saveRubrieken(rubrieken)
  }, [rubrieken])

  useEffect(() => {
    saveHoursEnabled(hoursEnabled)
  }, [hoursEnabled])

  // De melding van de spraakbediening verdwijnt vanzelf na een paar seconden.
  // Elke seconde telt het rondje bij "Ongedaan maken" één af (8, 7 … 1).
  // Bij een nieuwe melding begint het tellen meteen weer bij 6.
  const [voiceSecondsLeft, setVoiceSecondsLeft] = useState(VOICE_MESSAGE_SECONDS)
  const [countedMessage, setCountedMessage] = useState(voiceMessage)
  if (countedMessage !== voiceMessage) {
    setCountedMessage(voiceMessage)
    setVoiceSecondsLeft(VOICE_MESSAGE_SECONDS)
  }
  useEffect(() => {
    if (!voiceMessage) return
    const timer = setTimeout(() => {
      if (voiceSecondsLeft <= 1) setVoiceMessage(null)
      else setVoiceSecondsLeft(voiceSecondsLeft - 1)
    }, 1000)
    return () => clearTimeout(timer)
  }, [voiceMessage, voiceSecondsLeft])

  // Een app op het beginscherm blijft soms dagen open staan: werk "vandaag" bij
  // zodra de app weer in beeld komt.
  useEffect(() => {
    function refreshToday() {
      if (document.visibilityState === 'visible') setToday(new Date())
    }
    document.addEventListener('visibilitychange', refreshToday)
    return () => document.removeEventListener('visibilitychange', refreshToday)
  }, [])

  const todayKey = dateKey(today)
  const isThisWeek = dateKey(slide ? slide.target : monday) === dateKey(thisMonday)
  // Thuis staat altijd aan; de andere overzichten alleen als hun vervoervorm aan staat.
  const reminders = dueReminders(declared, enabledModes, today)
  const overviewModes = (Object.keys(OVERVIEWS) as (keyof typeof OVERVIEWS)[]).filter((mode) =>
    enabledModes.includes(mode),
  )

  // De week die getoond wordt of waar de strook al naartoe schuift.
  const shownMonday = slide ? slide.target : monday

  function goToWeek(next: Date) {
    // Tik je snel nog een keer, dan is de vorige wissel meteen klaar.
    const from = shownMonday
    if (slide) setMonday(slide.target)
    setSettling(false)
    if (next.getTime() === from.getTime() || prefersReducedMotion()) {
      setSlide(null)
      setMonday(next)
      return
    }
    setSlide({ target: next, dir: next.getTime() > from.getTime() ? 1 : -1 })
  }

  function finishSlide() {
    if (slide) setMonday(slide.target)
    setSlide(null)
    setSettling(false)
  }

  // Vangnet als de browser het einde van het schuiven niet meldt (bijv. als de app op de achtergrond gaat).
  useEffect(() => {
    if (!slide) return
    const timer = setTimeout(finishSlide, SLIDE_MS + 750)
    return () => clearTimeout(timer)
  })

  // Swipen: naar links = volgende week, naar rechts = vorige week. Tijdens het swipen schuift de week
  // met de vinger mee. Alleen een duidelijke, vooral horizontale beweging telt, zodat scrollen en tikken
  // gewoon werken.
  const touchStart = useRef<{ x: number; y: number; direction: 'horizontal' | 'vertical' | null } | null>(null)

  function handleTouchStart(e: TouchEvent) {
    if (slide) finishSlide()
    setDragX(0)
    if (e.touches.length !== 1) {
      touchStart.current = null
      return
    }
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, direction: null }
  }

  function handleTouchMove(e: TouchEvent) {
    const start = touchStart.current
    if (!start || e.touches.length !== 1) return
    const dx = e.touches[0].clientX - start.x
    const dy = e.touches[0].clientY - start.y
    if (start.direction === null && Math.max(Math.abs(dx), Math.abs(dy)) >= SWIPE_LOCK_DISTANCE) {
      start.direction = Math.abs(dx) >= Math.abs(dy) * 1.5 ? 'horizontal' : 'vertical'
    }
    if (start.direction === 'horizontal') setDragX(dx)
  }

  function handleTouchEnd(e: TouchEvent) {
    const start = touchStart.current
    touchStart.current = null
    if (dragX !== 0) {
      setDragX(0)
      setSettling(!prefersReducedMotion())
    }
    if (!start || e.changedTouches.length === 0 || start.direction === 'vertical') return
    const dx = e.changedTouches[0].clientX - start.x
    const dy = e.changedTouches[0].clientY - start.y
    if (Math.abs(dx) < SWIPE_MIN_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return
    goToWeek(addDays(shownMonday, dx < 0 ? 7 : -7))
  }

  function renderDay(day: Date) {
    const key = dateKey(day)
    const isToday = key === todayKey
    const chosen = registrations[key] ?? []
    // Ritomschrijving (F37): alleen op een dag met Trein, Fiets of Auto die aan staan.
    const travel = travelModes(chosen, enabledModes)
    const trip = travel.length > 0 ? trips[key] : undefined
    return (
      <li
        key={key}
        className={isToday ? 'day today' : 'day'}
        aria-label={longLabel(day)}
        aria-current={isToday ? 'date' : undefined}
      >
        <div className="day-label">
          {shortLabel(day)}
          {isToday && <span className="today-tag">vandaag</span>}
          {trip && <span className="trip-text">{trip}</span>}
          {travel.length > 0 && (
            <button
              type="button"
              className={trip ? 'trip-chip filled' : 'trip-chip'}
              aria-label={`Ritomschrijving op ${longLabel(day)}`}
              aria-expanded={editingTrip === key}
              onClick={() => setEditingTrip(editingTrip === key ? null : key)}
            >
              <PenLine size={14} strokeWidth={2} aria-hidden />
            </button>
          )}
          {hoursEnabled && renderHoursChip(day)}
        </div>
        {editingTrip === key && travel.length > 0 && (
          <TripDialog
            title={`Rit ${shortLabel(day)} · ${modesText(travel)}`}
            value={trips[key] ?? ''}
            speech={showMic}
            onCancel={() => setEditingTrip(null)}
            onSave={(text) => {
              setTrips((prev) => {
                const next = { ...prev }
                if (text) next[key] = text
                else delete next[key]
                return next
              })
              setEditingTrip(null)
            }}
          />
        )}
        <div className="modes" role="group" aria-label={`Vervoer op ${longLabel(day)}`}>
          {enabledModes.map((mode) => {
            const { label, Icon } = MODE_INFO[mode]
            const selected = chosen.includes(mode)
            return (
              <button
                key={mode}
                type="button"
                className={selected ? 'mode selected' : 'mode'}
                aria-pressed={selected}
                onClick={() => choose(day, mode)}
              >
                <Icon size={20} strokeWidth={1.75} aria-hidden />
                <span>{label}</span>
              </button>
            )
          })}
        </div>
      </li>
    )
  }

  // Klokje rechts naast de datum (F33): met het totaal als er uren zijn, anders alleen het klokje.
  function renderHoursChip(day: Date) {
    const total = sumHours(hours[dateKey(day)] ?? [])
    return (
      <button
        type="button"
        className={total > 0 ? 'hours-chip filled' : 'hours-chip'}
        aria-label={total > 0 ? `Uren op ${longLabel(day)}: ${formatHours(total)} uur` : `Uren op ${longLabel(day)}`}
        onClick={() => {
          setHoursDay(day)
          setScreen('dag')
        }}
      >
        <Clock size={14} strokeWidth={2} aria-hidden />
        {total > 0 && <span>{formatHours(total)} u</span>}
      </button>
    )
  }

  function setDayHours(day: Date, lines: HourLine[] | undefined) {
    const key = dateKey(day)
    setHours((prev) => {
      const next = { ...prev }
      if (lines && lines.length > 0) next[key] = lines
      else delete next[key]
      return next
    })
  }

  function choose(day: Date, mode: Mode) {
    const key = dateKey(day)
    setRegistrations((prev) => {
      const next = { ...prev }
      const modes = toggleMode(prev[key] ?? [], mode)
      if (modes.length > 0) next[key] = modes
      else delete next[key]
      return next
    })
  }

  // De spraakherkenning geeft soms een paar mogelijke zinnen; de eerste die klopt, telt.
  function handleHeard(alternatives: string[]) {
    // Op het scherm Uren spreek je per rubriek één regel in: alleen uren en omschrijving (F36).
    if (screen === 'dag') {
      if (!voiceRubriek) return
      const results = alternatives.map((text) => parseHoursLine(text, voiceRubriek))
      const result = results.find((r) => r.ok) ?? results[0]
      if (!result.ok) {
        setVoiceMessage({ kind: 'error', text: result.error })
        return
      }
      const key = dateKey(hoursDay)
      const before = hours[key]
      const day = hoursDay
      setDayHours(day, [...(before ?? []), result.line])
      setVoiceMessage({
        kind: 'ok',
        text: hoursConfirmation(result.line, rubriekNaam(rubrieken, result.line.rubriek), day),
        undo: () => setDayHours(day, before),
      })
      return
    }
    const results = alternatives.map((text) =>
      parseVoiceCommand(text, new Date(), shownMonday, enabledModes, hoursEnabled ? rubrieken : null),
    )
    const command = results.find((r) => r.ok) ?? results[0]
    if (!command.ok) {
      setVoiceMessage({ kind: 'error', text: command.error })
      return
    }
    // Alleen naar een week gaan (F31), er verandert niets aan de keuzes.
    if ('goto' in command) {
      setVoiceMessage({ kind: 'ok', text: gotoConfirmation(command.goto, new Date()) })
      if (command.goto.getTime() !== shownMonday.getTime()) goToWeek(command.goto)
      return
    }
    const key = dateKey(command.date)
    if ('hours' in command) {
      // Uren inspreken (F35): er komt een regel bij; "Ongedaan maken" haalt hem weer weg.
      const before = hours[key]
      setDayHours(command.date, [...(before ?? []), command.hours])
      setVoiceMessage({
        kind: 'ok',
        text: hoursConfirmation(command.hours, rubriekNaam(rubrieken, command.hours.rubriek), command.date),
        undo: () => setDayHours(command.date, before),
      })
    } else {
      const before = registrations[key]
      setRegistrations((prev) => ({ ...prev, [key]: command.modes }))
      setVoiceMessage({
        kind: 'ok',
        text: confirmation(command.modes, command.date),
        undo: () =>
          setRegistrations((prev) => {
            const next = { ...prev }
            if (before) next[key] = before
            else delete next[key]
            return next
          }),
      })
    }
    const week = mondayOf(command.date)
    if (week.getTime() !== shownMonday.getTime()) goToWeek(week)
  }

  function undoVoice() {
    voiceMessage?.undo?.()
    setVoiceMessage(null)
  }

  function toggleListening() {
    if (speech.listening) {
      speech.stop()
      return
    }
    setVoiceMessage(null)
    speech.start()
  }

  // Microfoon met plusje bij een rubriek op het scherm Uren (F36).
  function toggleListeningFor(rubriek: string) {
    if (speech.listening) {
      speech.stop()
      if (voiceRubriek === rubriek) return
    }
    setVoiceRubriek(rubriek)
    setVoiceMessage(null)
    speech.start()
  }

  // Meldingen en microfoonknop van de spraakbediening, op het weekscherm en op het scherm Uren.
  const voiceMessages = (
    <>
      {showMic && speech.listening && (
        <section className="voice" aria-live="polite">
          <p>
            {screen === 'dag' ? (
              <>
                <strong>Luisteren voor {rubriekNaam(rubrieken, voiceRubriek ?? '')}…</strong> Zeg bijvoorbeeld: "2 uur overleg".
              </>
            ) : (
              <>
                <strong>Luisteren…</strong> Zeg bijvoorbeeld: "fiets op 1 oktober".
              </>
            )}
          </p>
        </section>
      )}
      {showMic && !speech.listening && voiceMessage && (
        <section className={voiceMessage.kind === 'error' ? 'voice error' : 'voice'} aria-live="polite">
          <p role="status">{voiceMessage.text}</p>
          {voiceMessage.undo && (
            <button type="button" className="voice-undo" aria-label="Ongedaan maken" title="Ongedaan maken" onClick={undoVoice}>
              <Undo2 size={18} strokeWidth={2} aria-hidden />
              <span className="voice-countdown" data-testid="afteller" aria-hidden>
                {voiceSecondsLeft}
              </span>
            </button>
          )}
          <button type="button" className="voice-close" aria-label="Melding sluiten" onClick={() => setVoiceMessage(null)}>
            <X size={18} strokeWidth={1.75} aria-hidden />
          </button>
        </section>
      )}
    </>
  )
  const micButton = (
    showMic && (
      <button
        type="button"
        className={speech.listening ? 'icon-button mic listening' : 'icon-button mic'}
        aria-label={speech.listening ? 'Stoppen met luisteren' : 'Inspreken'}
        aria-pressed={speech.listening}
        onClick={toggleListening}
      >
        <Mic size={18} strokeWidth={2} aria-hidden />
      </button>
    )
  )

  if (screen === 'settings') {
    return (
      <Settings
        autoBackup={autoBackup}
        registrations={registrations}
        enabledModes={enabledModes}
        onChangeEnabledModes={setEnabledModes}
        declared={declared}
        speechEnabled={speechEnabled}
        onChangeSpeechEnabled={setSpeechEnabled}
        hoursEnabled={hoursEnabled}
        onChangeHoursEnabled={setHoursEnabled}
        hours={hours}
        rubrieken={rubrieken}
        trips={trips}
        onChangeRubrieken={setRubrieken}
        onDeleteRubriek={(id) => {
          setRubrieken((prev) => prev.filter((r) => r.id !== id))
          setHours((prev) => withoutRubriek(prev, id))
        }}
        onRestore={(restored, restoredDeclared, restoredHours, restoredTrips) => {
          // Een backup van voor WoonWerk 1.21 heeft geen ritomschrijvingen; dan blijven de huidige staan.
          if (restoredTrips) setTrips(restoredTrips)
          setRegistrations(restored)
          // Een backup van voor WoonWerk 1.10 heeft geen gedeclareerde dagen; dan blijven de huidige staan.
          if (restoredDeclared) setDeclared(restoredDeclared)
          // Een backup van voor WoonWerk 1.17 heeft geen uren; dan blijven de huidige uren en rubrieken staan.
          if (restoredHours) {
            setHours(restoredHours.uren)
            setRubrieken(restoredHours.rubrieken)
          }
        }}
        onClose={() => setScreen('week')}
      />
    )
  }

  if (screen === 'info') {
    return <Info onClose={() => setScreen('week')} />
  }

  if (screen === 'uren') {
    return <HoursOverview hours={hours} rubrieken={rubrieken} today={today} onClose={() => setScreen('week')} />
  }

  if (screen === 'dag') {
    return (
      <DayHours
        day={hoursDay}
        today={today}
        hours={hours}
        rubrieken={rubrieken}
        onChange={(lines) => setDayHours(hoursDay, lines)}
        onChangeDay={setHoursDay}
        speakLine={
          showMic ? { listening: speech.listening ? voiceRubriek : null, onToggle: toggleListeningFor } : undefined
        }
        bottom={showMic && (speech.listening || voiceMessage) ? voiceMessages : undefined}
        onClose={() => {
          // Terug naar de week van de dag die als laatste open stond.
          setSlide(null)
          setMonday(mondayOf(hoursDay))
          setScreen('week')
        }}
      />
    )
  }

  if (screen !== 'week') {
    const { title, check } = OVERVIEWS[screen]
    const { label, Icon } = MODE_INFO[screen]
    return (
      <Overview
        mode={screen}
        title={title}
        Icon={Icon}
        Badge={check ? Check : undefined}
        iconLabel={label}
        registrations={registrations}
        trips={screen === 'trein' || screen === 'fiets' || screen === 'auto' ? trips : undefined}
        today={today}
        declared={
          isDeclaredMode(screen)
            ? {
                date: declared[screen],
                onChange: (date) =>
                  setDeclared((prev) => {
                    const next = { ...prev }
                    if (date) next[screen] = date
                    else delete next[screen]
                    return next
                  }),
              }
            : undefined
        }
        onClose={() => setScreen('week')}
      />
    )
  }

  return (
    <main
      className="app week"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => {
        touchStart.current = null
        setDragX(0)
      }}
    >
      <header className="header">
        <h1>WoonWerk</h1>
        <div className="header-actions">
          <button type="button" className="icon-button" aria-label="Informatie" onClick={() => setScreen('info')}>
            <InfoIcon size={20} strokeWidth={1.75} aria-hidden />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Instellingen en backup"
            onClick={() => setScreen('settings')}
          >
            <SettingsIcon size={20} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
        <nav className="week-nav" aria-label="Week kiezen">
          <button
            type="button"
            className="icon-button"
            aria-label="Vorige week"
            onClick={() => goToWeek(addDays(shownMonday, -7))}
          >
            <ChevronLeft size={20} strokeWidth={1.75} aria-hidden />
          </button>
          <span className="week-label">{weekLabel(shownMonday, today.getFullYear())}</span>
          <button
            type="button"
            className="icon-button"
            aria-label="Volgende week"
            onClick={() => goToWeek(addDays(shownMonday, 7))}
          >
            <ChevronRight size={20} strokeWidth={1.75} aria-hidden />
          </button>
          <button
            type="button"
            className="today-button"
            disabled={isThisWeek}
            onClick={() => goToWeek(thisMonday)}
          >
            Deze week
          </button>
        </nav>
      </header>

      <div className="week-viewport">
        <div
          className={slide || settling ? 'week-track sliding' : 'week-track'}
          style={{
            transform: slide
              ? `translateX(${slide.dir === 1 ? -200 : 0}%)`
              : `translateX(calc(-100% + ${dragX}px))`,
          }}
          onTransitionEnd={(e) => {
            if (e.target === e.currentTarget) finishSlide()
          }}
        >
          {[
            slide?.dir === -1 ? slide.target : addDays(monday, -7),
            monday,
            slide?.dir === 1 ? slide.target : addDays(monday, 7),
          ].map((weekStart) => {
            const current = weekStart === monday
            return (
              // Vaste sleutel per week, zodat de binnengeschoven week na het schuiven gewoon blijft staan.
              <ol key={dateKey(weekStart)} className="days" aria-hidden={current ? undefined : true} inert={!current}>
                {workdays(weekStart).map(renderDay)}
              </ol>
            )
          })}
        </div>
      </div>

      <div className="bottom">
        {installPrompt.show && !installPrompt.ios && (
          <section className="install" aria-label="App installeren">
            <p>WoonWerk als app installeren?</p>
            <button type="button" onClick={installPrompt.notNow}>
              Niet nu
            </button>
            <button type="button" className="install-now" onClick={installPrompt.install}>
              Installeren
            </button>
          </section>
        )}
        {installPrompt.show && installPrompt.ios && (
          // Een iPhone of iPad kan het installeren niet zelf vragen: de app legt uit hoe het moet (F18).
          <section className="install" aria-label="App installeren">
            {installHow ? (
              <>
                <p>
                  Tik op de Deel-knop <Share size={16} strokeWidth={2} aria-label="(vierkantje met pijl omhoog)" />{' '}
                  (in Safari soms eerst op ⋯) en kies <strong>Zet op beginscherm</strong>.
                </p>
                <button type="button" className="install-now" onClick={installPrompt.notNow}>
                  Oké
                </button>
              </>
            ) : (
              <>
                <p>WoonWerk als app installeren?</p>
                <button type="button" onClick={installPrompt.notNow}>
                  Niet nu
                </button>
                <button type="button" className="install-now" onClick={() => setInstallHow(true)}>
                  Hoe?
                </button>
              </>
            )}
          </section>
        )}
        {newVersion && <NewVersion version={newVersion} onClose={() => setNewVersion(null)} />}
        {autoMelding && (
          <section className={autoMelding.kind === 'error' ? 'new-version error' : 'new-version'} aria-label="Automatische backup">
            <div>
              <strong>Automatische backup</strong>
              <p>{autoMelding.text}</p>
            </div>
            <button
              type="button"
              className="new-version-close"
              aria-label="Melding automatische backup sluiten"
              onClick={() => setAutoMelding(null)}
            >
              <X size={18} strokeWidth={1.75} aria-hidden />
            </button>
          </section>
        )}
        {reminders.map(({ mode, title, text }) => (
          <button key={mode} type="button" className="reminder" onClick={() => setScreen(mode)}>
            <BadgeIcon Icon={MODE_INFO[mode].Icon} />
            <span>
              <strong>{title}</strong>
              <span>{text}</span>
            </span>
          </button>
        ))}
        {voiceMessages}
        <nav
          className={overviewModes.length + (hoursEnabled ? 1 : 0) >= 6 ? 'overview-bar crowded' : 'overview-bar'}
          aria-label="Overzichten"
        >
          {micButton}
          {overviewModes.map((mode) => {
            const { title, check } = OVERVIEWS[mode]
            return (
              <button key={mode} type="button" className="icon-button" aria-label={title} onClick={() => setScreen(mode)}>
                <BadgeIcon Icon={MODE_INFO[mode].Icon} Badge={check ? Check : undefined} />
              </button>
            )
          })}
          {hoursEnabled && (
            <button type="button" className="icon-button" aria-label="Overzicht uren" onClick={() => setScreen('uren')}>
              <BadgeIcon Icon={Clock} Badge={Check} />
            </button>
          )}
        </nav>
      </div>
    </main>
  )
}
