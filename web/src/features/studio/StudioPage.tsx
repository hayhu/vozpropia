import { useEffect, useId, useRef, useState } from 'react'
import { generate, getProfile } from '../../api/engine'
import { ApiError, errorMessage } from '../../api/http'
import type { GenerateResult } from '../../api/types'
import { Icon } from '../../components/Icon'
import { EmptyState, Notice, Spinner } from '../../components/Notice'
import { useAsr } from '../../hooks/useAsr'
import { useElapsed } from '../../hooks/useElapsed'
import { useObjectUrl } from '../../hooks/useObjectUrl'
import { useOutputLanguages } from '../../hooks/useOutputLanguages'
import { LanguageCombobox } from '../../components/LanguageCombobox'
import { isDemo, useProfiles } from '../../hooks/useProfiles'
import { useEngine } from '../../lib/engineContext'
import { downloadName, formatClock, formatNumber, formatSeconds } from '../../lib/format'
import { DEFAULT_OUTPUT_LANGUAGE, FREQUENT_LANGUAGES, baseCode, languageLabel } from '../../lib/languages'
import { ROUTES, href } from '../../lib/router'
import { ALL_TEMPLATE_TEXTS, templatesFor } from '../../lib/scripts'
import { AsrOffer } from '../setup/AsrOffer'
import { SetupPanel } from '../setup/SetupPanel'
import { TranslatePanel } from './TranslatePanel'

const MAX_CHARS = 5000
const CHUNK_CHARS = 800
const LAST_VOICE_KEY = 'vozpropia.lastVoice'
const LAST_LANGUAGE_KEY = 'vozpropia.outputLanguage'

type Gen =
  | { phase: 'idle' }
  | { phase: 'generating'; since: number }
  | { phase: 'done'; result: GenerateResult; voiceName: string; at: Date }
  | { phase: 'error'; message: string; retryAfter: number | null }

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function store(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    /* private mode */
  }
}

const readLastVoice = () => readStored(LAST_VOICE_KEY)

function ResultPanel({ gen, modelReady }: { gen: Gen; modelReady: boolean }) {
  const since = gen.phase === 'generating' ? gen.since : null
  const elapsed = useElapsed(since, 500)
  const blob = gen.phase === 'done' ? gen.result.blob : null
  const url = useObjectUrl(blob)
  const { modelStatus } = useEngine()

  if (gen.phase === 'generating') {
    return (
      <div className="result result--busy" role="status" aria-live="polite">
        <div className="eq" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <p className="result__clock">{formatClock(elapsed)}</p>
        <p className="result__title">Generando la locución…</p>
        <p className="muted">
          {!modelReady || modelStatus?.status === 'loading'
            ? 'La primera generación carga el modelo en memoria: puede tardar alrededor de un minuto. Las siguientes son mucho más rápidas.'
            : 'Suele tardar unos segundos por frase.'}
        </p>
      </div>
    )
  }

  if (gen.phase === 'done' && url) {
    const { result } = gen
    const rtf = result.duration && result.genTime ? result.genTime / result.duration : null
    return (
      <div className="result result--done">
        <p className="eyebrow">Resultado · {gen.voiceName}</p>
        <audio className="player" controls src={url} aria-label={`Locución generada con ${gen.voiceName}`} />
        <dl className="result__meta">
          <div>
            <dt>Duración</dt>
            <dd>{formatSeconds(result.duration)}</dd>
          </div>
          <div>
            <dt>Tiempo de generación</dt>
            <dd>
              {formatSeconds(result.genTime)}
              {rtf ? <span className="muted"> ({formatNumber(rtf, 2)}× tiempo real)</span> : null}
            </dd>
          </div>
          {result.seed !== null ? (
            <div>
              <dt>Semilla</dt>
              <dd>{result.seed}</dd>
            </div>
          ) : null}
        </dl>
        <div className="actions actions--start">
          <a className="btn btn--primary" href={url} download={downloadName(gen.voiceName, gen.at)}>
            <Icon name="download" /> Descargar WAV
          </a>
          <a className="btn btn--ghost" href={`#${ROUTES.history}`}>
            Ver historial
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className="result result--empty">
      <Icon name="wave" size={32} />
      <p>Tu locución aparecerá aquí.</p>
      <p className="muted">Escribe un texto, elige la voz y pulsa «Generar».</p>
    </div>
  )
}

export function StudioPage({ voiceParam }: { voiceParam: string | null }) {
  const { setup, connection, modelStatus, refreshSetup } = useEngine()
  // Stays true through an engine blip (setup keeps 'ready'), so the page and
  // the text being written stay mounted; generating waits for the engine.
  const ready = setup === 'ready'
  const online = connection === 'up'
  const { profiles, loading, error, reload } = useProfiles(ready)
  const [chosenVoice, setChosenVoice] = useState<string | null>(voiceParam)
  const [seenParam, setSeenParam] = useState(voiceParam)
  const [language, setLanguageState] = useState(() => readStored(LAST_LANGUAGE_KEY) ?? DEFAULT_OUTPUT_LANGUAGE)
  const { options: langOptions, source: langSource } = useOutputLanguages(ready)
  const [text, setText] = useState('')
  // Spanish source for local translation; kept while switching languages.
  const [translateOpen, setTranslateOpen] = useState(false)
  const [translateSource, setTranslateSource] = useState('')
  const [translatedFor, setTranslatedFor] = useState<string | null>(null)
  const [speed, setSpeed] = useState(1)
  const [seed, setSeed] = useState('')
  const [gen, setGen] = useState<Gen>({ phase: 'idle' })
  const [formError, setFormError] = useState<string | null>(null)
  const id = useId()
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => () => abortRef.current?.abort(), [])

  // A link like #/estudio?voz=ab12cd34 selects that voice (derived-state reset).
  if (voiceParam !== seenParam) {
    setSeenParam(voiceParam)
    if (voiceParam) setChosenVoice(voiceParam)
  }

  // Selection: explicit choice → last used → newest own voice → anything.
  const lastVoice = readLastVoice()
  const selected =
    profiles.find((p) => p.id === chosenVoice) ??
    profiles.find((p) => p.id === lastVoice) ??
    profiles.find((p) => !isDemo(p)) ??
    profiles[0]
  const voiceId = selected?.id ?? ''

  // Output language: chosen per generation, independent of the language the
  // reference sample was recorded in (a Spanish voice can speak Japanese).
  const outputLanguage = langOptions.some((o) => o.value === language)
    ? language
    : (langOptions.find((o) => o.value === DEFAULT_OUTPUT_LANGUAGE)?.value ?? language)
  const outputCode = baseCode(outputLanguage)
  const templates = templatesFor(outputCode)
  const setVoiceId = (idValue: string) => setChosenVoice(idValue)

  const onLanguageChange = (next: string) => {
    setLanguageState(next)
    store(LAST_LANGUAGE_KEY, next)
    // Swap an untouched template for the same idea in the new language.
    if (!text.trim() || ALL_TEMPLATE_TEXTS.has(text)) setText(templatesFor(baseCode(next))[0]?.text ?? '')
  }

  // A voice without transcript can only be used if the engine can
  // transcribe its reference (OmniVoice needs the text of the sample).
  const needsTranscript = !!selected && !isDemo(selected) && !selected.ref_text?.trim()
  const asr = useAsr(online && ready && needsTranscript)
  const blockedNoTranscript = needsTranscript && asr.state !== 'ready' && asr.state !== 'checking'

  useEffect(() => {
    if (voiceId) store(LAST_VOICE_KEY, voiceId)
  }, [voiceId])

  if (!ready) {
    return (
      <div className="page">
        <div className="page__head">
          <h1 tabIndex={-1}>Estudio</h1>
          <p className="muted">Prepara el motor para empezar a generar locuciones con tus voces.</p>
        </div>
        <SetupPanel />
      </div>
    )
  }

  const own = profiles.filter((p) => !isDemo(p))
  const demos = profiles.filter(isDemo)
  const chars = text.length
  const generating = gen.phase === 'generating'
  const modelReady = modelStatus?.status === 'ready'

  const onGenerate = async () => {
    setFormError(null)
    const clean = text.trim()
    if (!clean) {
      setFormError('Escribe el texto que quieres que diga la voz.')
      return
    }
    if (!voiceId) {
      setFormError('Elige una voz.')
      return
    }
    let seedValue: number | null = null
    if (seed.trim()) {
      seedValue = Number(seed)
      if (!Number.isInteger(seedValue) || seedValue < 0) {
        setFormError('La semilla debe ser un número entero positivo (o déjala vacía).')
        return
      }
    }
    const controller = new AbortController()
    abortRef.current = controller
    setGen({ phase: 'generating', since: Date.now() })
    try {
      // The engine silently falls back to a default voice for unknown ids.
      const profile = await getProfile(voiceId)
      if (!profile) {
        setGen({ phase: 'error', message: 'La voz seleccionada ya no existe. Elige otra.', retryAfter: null })
        void reload()
        return
      }
      const result = await generate({ text: clean, profileId: profile.id, language: outputLanguage, speed, seed: seedValue }, controller.signal)
      setGen({ phase: 'done', result, voiceName: profile.name, at: new Date() })
    } catch (err) {
      if (controller.signal.aborted) return
      if (err instanceof ApiError && err.status === 403 && err.code === 'model_licence_required') {
        setGen({ phase: 'idle' })
        void refreshSetup()
        return
      }
      if (err instanceof ApiError && err.status === 503) {
        setGen({
          phase: 'error',
          message: `El motor está ocupado o se ha quedado sin tiempo (${err.message}). Vuelve a intentarlo${err.retryAfter ? ` en ${err.retryAfter} s` : ' en unos segundos'}.`,
          retryAfter: err.retryAfter,
        })
        return
      }
      setGen({ phase: 'error', message: errorMessage(err), retryAfter: null })
    }
  }

  if (!loading && !error && profiles.length === 0) {
    return (
      <div className="page">
        <div className="page__head">
          <h1 tabIndex={-1}>Estudio</h1>
        </div>
        <EmptyState
          icon="mic"
          title="Primero, crea tu voz"
          action={
            <a className="btn btn--primary btn--lg" href={`#${ROUTES.newVoice}`}>
              <Icon name="plus" /> Crear mi primera voz
            </a>
          }
        >
          Graba unos 15 segundos leyendo un texto y VozPropia la clonará en tu equipo. Después podrás hacerla hablar aquí.
        </EmptyState>
      </div>
    )
  }

  return (
    <div className="page">
      <div className="page__head page__head--row">
        <div>
          <h1 tabIndex={-1}>Estudio</h1>
          <p className="muted">Escribe un texto y escúchalo con tu voz clonada.</p>
        </div>
        <a className="btn btn--ghost" href={`#${ROUTES.newVoice}`}>
          <Icon name="plus" /> Nueva voz
        </a>
      </div>

      {error ? (
        <Notice
          tone="bad"
          role="alert"
          title="No se han podido cargar las voces"
          action={
            <button type="button" className="btn btn--ghost" onClick={() => void reload()}>
              Reintentar
            </button>
          }
        >
          {error}
        </Notice>
      ) : null}

      <div className="studio">
        <form
          className="card studio__composer"
          onSubmit={(e) => {
            e.preventDefault()
            if (!generating) void onGenerate()
          }}
        >
          <div className="row-2">
            <div className="field">
              <label htmlFor={`${id}-voice`}>Voz</label>
              {loading && !profiles.length ? (
                <Spinner label="Cargando voces…" />
              ) : (
                <select id={`${id}-voice`} value={voiceId} onChange={(e) => setVoiceId(e.target.value)} disabled={generating}>
                  {own.length ? (
                    <optgroup label="Mis voces">
                      {own.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                  {demos.length ? (
                    <optgroup label="Demostración">
                      {demos.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </select>
              )}
            </div>
            <LanguageCombobox
              label="Idioma de salida"
              options={langOptions}
              frequent={FREQUENT_LANGUAGES}
              value={outputLanguage}
              onChange={onLanguageChange}
              disabled={generating}
              describedBy={`${id}-lang-hint`}
            />
          </div>
          {needsTranscript && blockedNoTranscript && selected ? (
            <Notice tone="warn" title={`«${selected.name}» no tiene transcripción`}>
              <p>
                OmniVoice necesita el texto exacto de la muestra de referencia, y este equipo no tiene transcripción
                automática activa, así que el motor no podrá clonar esta voz.{' '}
                <a href={href(ROUTES.voices, { voz: selected.id })}>Escribe la transcripción en Mis voces</a> (botón
                Editar) o instala la transcripción automática:
              </p>
              <AsrOffer asr={asr} />
            </Notice>
          ) : null}
          <p id={`${id}-lang-hint`} className="hint lang-hint">
            <Icon name="globe" size={14} /> Escribe el texto en el idioma de salida; la voz conserva tu timbre.
            {selected && selected.language && selected.language.toLowerCase() !== 'auto'
              ? ` La muestra de «${selected.name}» está en ${languageLabel(selected.language).toLowerCase()}.`
              : ''}
            {langSource === 'engine'
              ? ` ${langOptions.length} idiomas disponibles en el motor.`
              : langSource === 'fallback'
                ? ' (Lista de idiomas integrada: el motor no la ha facilitado.)'
                : ''}
          </p>

          <div className="field">
            <div className="field__labelrow">
              <label htmlFor={`${id}-text`}>Texto</label>
              <span
                id={`${id}-count`}
                className={chars > CHUNK_CHARS ? 'counter is-warn' : 'counter'}
                aria-live="polite"
              >
                {chars.toLocaleString('es-ES')} / {MAX_CHARS.toLocaleString('es-ES')}
              </span>
            </div>
            <textarea
              id={`${id}-text`}
              className="studio__text"
              lang={outputCode || undefined}
              rows={8}
              maxLength={MAX_CHARS}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Escribe aquí lo que quieres que diga la voz…"
              aria-describedby={`${id}-count ${id}-text-hint`}
              disabled={generating}
            />
            {translatedFor === outputLanguage && text.trim() ? (
              <p className="hint hint--info" role="status">
                <Icon name="globe" size={14} /> Traducción automática local (NLLB-200). Revísala antes de generar.
              </p>
            ) : null}
            <p id={`${id}-text-hint`} className={chars > CHUNK_CHARS ? 'hint hint--warn' : 'hint'}>
              {chars > CHUNK_CHARS
                ? 'Texto largo: se generará por fragmentos de unas 800 letras unidos de forma natural. Tardará más.'
                : 'Usa puntuación normal: las comas y los puntos marcan las pausas y la entonación.'}
            </p>
          </div>

          {outputCode !== 'es' ? (
            <TranslatePanel
              outputLanguage={outputLanguage}
              outputLabel={languageLabel(outputLanguage)}
              open={translateOpen}
              onToggle={setTranslateOpen}
              source={translateSource}
              onSource={setTranslateSource}
              onTranslated={(translated) => {
                setText(translated.slice(0, MAX_CHARS))
                setTranslatedFor(outputLanguage)
              }}
              enabled={connection === 'up'}
              disabled={generating}
            />
          ) : null}

          <div className="templates" role="group" aria-label="Plantillas de texto">
            <span className="templates__label">Plantillas:</span>
            {templates.length === 0 ? (
              <span className="muted templates__none">
                Sin plantillas en {languageLabel(outputLanguage).toLowerCase()}: escribe tu propio texto.
              </span>
            ) : null}
            {templates.map((t) => (
              <button
                key={t.id}
                type="button"
                className="chip"
                onClick={() => setText(t.text)}
                disabled={generating}
                title={t.text}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="field">
            <div className="field__labelrow">
              <label htmlFor={`${id}-speed`}>Velocidad</label>
              <span className="counter">{formatNumber(speed, 2)}×</span>
            </div>
            <input
              id={`${id}-speed`}
              type="range"
              min={0.7}
              max={1.3}
              step={0.05}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              aria-valuetext={`${formatNumber(speed, 2)} veces`}
              disabled={generating}
            />
            <div className="range-labels muted" aria-hidden="true">
              <span>Más lenta</span>
              <span>Normal</span>
              <span>Más rápida</span>
            </div>
          </div>

          <details className="details">
            <summary>Opciones avanzadas</summary>
            <div className="field">
              <label htmlFor={`${id}-seed`}>Semilla (opcional)</label>
              <input
                id={`${id}-seed`}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={seed}
                onChange={(e) => setSeed(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="Aleatoria"
                aria-describedby={`${id}-seed-hint`}
                disabled={generating}
              />
              <p id={`${id}-seed-hint`} className="hint">
                Con la misma semilla, voz y texto obtendrás el mismo resultado. Déjala vacía para variar.
              </p>
            </div>
          </details>

          {formError ? (
            <p className="form-error" role="alert">
              {formError}
            </p>
          ) : null}

          <div className="actions actions--start">
            <button
              type="submit"
              className="btn btn--primary btn--lg"
              disabled={generating || !text.trim() || !selected || !online || blockedNoTranscript}
            >
              {generating ? <span className="spinner" aria-hidden="true" /> : <Icon name="sparkle" />}
              {generating ? 'Generando…' : 'Generar locución'}
            </button>
          </div>
        </form>

        <section className="card studio__result" aria-label="Resultado">
          {gen.phase === 'error' ? (
            <Notice tone="bad" role="alert" title="No se ha podido generar">
              {gen.message}
            </Notice>
          ) : null}
          <ResultPanel gen={gen} modelReady={modelReady} />
          <p className="hint studio__note">
            <Icon name="shield" size={14} /> Uso no comercial · solo voces propias o autorizadas. Todo se procesa en este
            equipo.
          </p>
        </section>
      </div>
    </div>
  )
}
