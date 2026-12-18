import { useEffect, useId, useRef, useState } from 'react'
import { createConsent } from '../../api/consents'
import { attestProfile, createProfile, getMaxRefSeconds, profileAudioUrl, transcribeReference } from '../../api/engine'
import { ApiError, errorMessage } from '../../api/http'
import type { Profile } from '../../api/types'
import { ConsentForm } from '../../components/ConsentForm'
import { Icon } from '../../components/Icon'
import { Notice } from '../../components/Notice'
import { Stepper } from '../../components/Stepper'
import { useAsr } from '../../hooks/useAsr'
import { useElapsed } from '../../hooks/useElapsed'
import { useObjectUrl } from '../../hooks/useObjectUrl'
import {
  DEFAULT_MAX_REF_SECONDS,
  REF_WINDOW_SECONDS,
  exportWav,
  processSample,
  type ProcessedSample,
} from '../../lib/audio'
import { EMPTY_CONSENT, attestationBasis, consentProblems, toConsentInput, type ConsentDraft } from '../../lib/consent'
import { useEngine } from '../../lib/engineContext'
import { formatClock, formatSeconds } from '../../lib/format'
import { AUTO_LANGUAGE, DEFAULT_SAMPLE_LANGUAGE, SAMPLE_LANGUAGES, baseCode } from '../../lib/languages'
import { ROUTES, href } from '../../lib/router'
import { READING_SCRIPT } from '../../lib/scripts'
import { AsrOffer } from '../setup/AsrOffer'
import { SetupBanner } from '../setup/SetupPanel'
import { QualityStep, type QualityOptions } from './QualityStep'
import { SampleStep, type Sample } from './SampleStep'

const STEPS = ['Consentimiento', 'Muestra', 'Calidad', 'Detalles']

interface Details {
  name: string
  language: string
  transcript: string
  transcriptTouched: boolean
}

type Submit =
  | { phase: 'idle' }
  | { phase: 'creating'; since: number }
  | { phase: 'registering'; profile: Profile }
  | { phase: 'register-failed'; profile: Profile; error: string }
  | { phase: 'create-failed'; error: string }
  | { phase: 'done'; profile: Profile }

interface Exported {
  wav: Blob
  seconds: number
  src: ProcessedSample
  trim: boolean
  max: number | null
}

let sampleSeq = 0

export function NewVoiceWizard() {
  const [step, setStep] = useState(0)
  const [consent, setConsent] = useState<ConsentDraft>(EMPTY_CONSENT)
  const [showConsentErrors, setShowConsentErrors] = useState(false)
  const [sample, setSample] = useState<Sample | null>(null)
  const [processed, setProcessed] = useState<{ id: number; data: ProcessedSample } | null>(null)
  const [processError, setProcessError] = useState<string | null>(null)
  const [options, setOptions] = useState<QualityOptions>({ trimSilence: true, limitLong: true })
  const [maxRef, setMaxRef] = useState(DEFAULT_MAX_REF_SECONDS)
  const [transcribing, setTranscribing] = useState<{ running: boolean; error: string | null }>({
    running: false,
    error: null,
  })
  const { connection } = useEngine()
  const asr = useAsr(connection === 'up' && step >= 1)
  const asrReady = asr.state === 'ready'
  const [exportedRaw, setExported] = useState<Exported | null>(null)
  const [details, setDetails] = useState<Details>({
    name: '',
    language: DEFAULT_SAMPLE_LANGUAGE,
    transcript: '',
    transcriptTouched: false,
  })
  const [showDetailErrors, setShowDetailErrors] = useState(false)
  const [submit, setSubmit] = useState<Submit>({ phase: 'idle' })
  const headingRef = useRef<HTMLHeadingElement>(null)
  const formId = useId()

  // The engine's transcript limit for reference clips (20 s today).
  useEffect(() => {
    let alive = true
    void getMaxRefSeconds().then((v) => {
      if (alive) setMaxRef(v)
    })
    return () => {
      alive = false
    }
  }, [])

  // Analyse every new sample in the background.
  useEffect(() => {
    if (!sample) return
    let alive = true
    processSample(sample.blob, maxRef)
      .then((data) => {
        if (alive) setProcessed({ id: sample.id, data })
      })
      .catch((err: unknown) => {
        if (alive) setProcessError(errorMessage(err))
      })
    return () => {
      alive = false
    }
  }, [sample, maxRef])

  // Re-encode the WAV that will be uploaded whenever the options change.
  const current = processed && sample && processed.id === sample.id ? processed.data : null
  const trimSilence = options.trimSilence
  const sentSeconds = current ? (trimSilence ? current.analysis.speechSeconds : current.analysis.totalSeconds) : 0
  const longSample = sentSeconds > maxRef
  // Over the limit the engine drops the transcript: cut to its own window.
  const maxSeconds = longSample && options.limitLong ? REF_WINDOW_SECONDS : null
  const exported =
    exportedRaw && exportedRaw.src === current && exportedRaw.trim === trimSilence && exportedRaw.max === maxSeconds
      ? exportedRaw
      : null
  useEffect(() => {
    if (!current) return
    let alive = true
    exportWav(current, { trimSilence, maxSeconds })
      .then((res) => {
        if (alive) setExported({ ...res, src: current, trim: trimSilence, max: maxSeconds })
      })
      .catch((err: unknown) => {
        if (alive) setProcessError(errorMessage(err))
      })
    return () => {
      alive = false
    }
  }, [current, trimSilence, maxSeconds])

  const previewUrl = useObjectUrl(step === 3 ? exported?.wav : undefined)
  // A clip over the limit is uploaded without a transcript (the engine would
  // discard it) and needs the engine's speech recognizer.
  const tooLong = !!exported && exported.seconds > maxRef + 0.05
  const speechCut = maxSeconds !== null
  const transcriptRequired = !tooLong && !asrReady
  const blockedTooLong = tooLong && !asrReady
  const transcriptMissing = transcriptRequired && !details.transcript.trim()

  const done = submit.phase === 'done'
  useEffect(() => {
    headingRef.current?.focus()
  }, [step, done])

  const problems = consentProblems(consent)
  const canNext =
    step === 0
      ? problems.length === 0
      : step === 1
        ? sample !== null
        : step === 2
          ? !!current && !current.analysis.blocking && !!exported
          : true

  const goNext = () => {
    if (step === 0 && problems.length) {
      setShowConsentErrors(true)
      return
    }
    if (!canNext) return
    if (step === 2 && sample) {
      // Prefill the transcript with the script the user read, unless the
      // speech was cut (then the text would no longer match the audio).
      if (!details.transcriptTouched) {
        const prefill = sample.source === 'record' && !speechCut ? READING_SCRIPT : ''
        setDetails((d) => ({ ...d, transcript: prefill }))
      }
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1))
  }

  const goBack = () => setStep((s) => Math.max(0, s - 1))

  const registerConsent = async (profile: Profile) => {
    setSubmit({ phase: 'registering', profile })
    try {
      await createConsent(toConsentInput(consent, profile.id, profile.name))
      await attestProfile(profile.id, attestationBasis(consent.relationship ?? 'self'))
      setSubmit({ phase: 'done', profile })
    } catch (err) {
      setSubmit({ phase: 'register-failed', profile, error: errorMessage(err) })
    }
  }

  const onTranscribe = async () => {
    if (!exported) return
    setTranscribing({ running: true, error: null })
    try {
      const iso = details.language === AUTO_LANGUAGE.value ? null : baseCode(details.language) || null
      const text = await transcribeReference(exported.wav, iso)
      if (!text) {
        setTranscribing({ running: false, error: 'No se ha reconocido ninguna palabra en la muestra. Escríbela tú.' })
        return
      }
      setDetails((d) => ({ ...d, transcript: text, transcriptTouched: true }))
      setTranscribing({ running: false, error: null })
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        void asr.refresh()
        setTranscribing({
          running: false,
          error: 'El motor no tiene un modelo de transcripción disponible. Escribe el texto o instala la transcripción automática.',
        })
        return
      }
      setTranscribing({ running: false, error: errorMessage(err) })
    }
  }

  const onCreate = async () => {
    if (!details.name.trim() || transcriptMissing || blockedTooLong) {
      setShowDetailErrors(true)
      return
    }
    if (!exported) return
    setSubmit({ phase: 'creating', since: Date.now() })
    let profile: Profile
    try {
      profile = await createProfile({
        name: details.name.trim(),
        audio: exported.wav,
        refText: tooLong ? '' : details.transcript.trim(),
        language: details.language,
      })
    } catch (err) {
      setSubmit({ phase: 'create-failed', error: errorMessage(err) })
      return
    }
    await registerConsent(profile)
  }

  const resetAll = () => {
    setStep(0)
    setConsent(EMPTY_CONSENT)
    setShowConsentErrors(false)
    setSample(null)
    setProcessed(null)
    setExported(null)
    setDetails({ name: '', language: DEFAULT_SAMPLE_LANGUAGE, transcript: '', transcriptTouched: false })
    setTranscribing({ running: false, error: null })
    setShowDetailErrors(false)
    setSubmit({ phase: 'idle' })
  }

  const creatingSince = submit.phase === 'creating' ? submit.since : null
  const elapsed = useElapsed(creatingSince, 1000)

  if (done && submit.phase === 'done') {
    const p = submit.profile
    return (
      <div className="page page--narrow">
        <div className="card success-card">
          <span className="gate__icon gate__icon--ok">
            <Icon name="check" size={28} />
          </span>
          <h1 ref={headingRef} tabIndex={-1}>
            Tu voz «{p.name}» está lista
          </h1>
          <p className="lead">
            Se ha guardado en tu biblioteca junto con el registro de consentimiento. Esta es la muestra de referencia:
          </p>
          <audio className="player" controls src={profileAudioUrl(p)} aria-label={`Muestra de referencia de ${p.name}`} />
          {p.ref_text ? (
            <p className="muted transcript-preview">
              <strong>Transcripción:</strong> {p.ref_text}
            </p>
          ) : (
            <p className="hint">
              No se ha guardado transcripción. Si el resultado no se parece, vuelve a crear la voz escribiendo el texto
              exacto de la muestra.
            </p>
          )}
          <div className="actions actions--center">
            <a className="btn btn--primary btn--lg" href={href(ROUTES.studio, { voz: p.id })}>
              <Icon name="sparkle" /> Probar esta voz
            </a>
            <a className="btn btn--ghost" href={href(ROUTES.voices, { voz: p.id })}>
              Ver Mis voces
            </a>
            <button type="button" className="btn btn--ghost" onClick={resetAll}>
              Crear otra voz
            </button>
          </div>
        </div>
      </div>
    )
  }

  const busy = submit.phase === 'creating' || submit.phase === 'registering'
  const nameMissing = showDetailErrors && !details.name.trim()

  return (
    <div className="page page--narrow">
      <div className="page__head">
        <a className="back-link" href={`#${ROUTES.voices}`}>
          <Icon name="arrowLeft" size={16} /> Mis voces
        </a>
        <h1 ref={headingRef} tabIndex={-1}>
          Nueva voz · <span className="muted">{STEPS[step]}</span>
        </h1>
      </div>
      <SetupBanner />
      <Stepper steps={STEPS} current={step} />

      <section className="card wizard-card" aria-label={`Paso ${step + 1} de ${STEPS.length}: ${STEPS[step]}`}>
        {step === 0 ? (
          <>
            <p className="lead">
              Solo puedes clonar tu propia voz o la de alguien que te haya dado permiso expreso. Este registro se guarda
              únicamente en tu equipo.
            </p>
            <ConsentForm value={consent} onChange={setConsent} showErrors={showConsentErrors} problems={problems} />
          </>
        ) : null}

        {step === 1 ? (
          <SampleStep
            sample={sample}
            onSample={(blob, source, fileName) => {
              setProcessError(null)
              setSample({ id: ++sampleSeq, blob, source, fileName })
            }}
            onClear={() => setSample(null)}
          />
        ) : null}

        {step === 2 ? (
          <QualityStep
            processed={current}
            error={processError}
            options={options}
            onOptions={setOptions}
            exported={exported}
            longSample={longSample}
            maxRefSeconds={maxRef}
            onBack={() => {
              setSample(null)
              setStep(1)
            }}
          />
        ) : null}

        {step === 3 ? (
          <form
            id={formId}
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              void onCreate()
            }}
          >
            <div className="field">
              <label htmlFor={`${formId}-name`}>Nombre de la voz</label>
              <input
                id={`${formId}-name`}
                type="text"
                maxLength={80}
                value={details.name}
                onChange={(e) => setDetails({ ...details, name: e.target.value })}
                aria-invalid={nameMissing || undefined}
                aria-describedby={nameMissing ? `${formId}-name-err` : undefined}
                placeholder={consent.ownerName ? `Ej.: ${consent.ownerName.trim()} · narración` : 'Ej.: Mi voz · narración'}
                disabled={busy}
              />
              {nameMissing ? (
                <p id={`${formId}-name-err`} className="form-error">
                  Ponle un nombre a la voz.
                </p>
              ) : null}
            </div>
            <div className="field">
              <label htmlFor={`${formId}-lang`}>Idioma de la muestra</label>
              <select
                id={`${formId}-lang`}
                value={details.language}
                onChange={(e) => setDetails({ ...details, language: e.target.value })}
                disabled={busy}
              >
                {SAMPLE_LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
                <option value={AUTO_LANGUAGE.value}>{AUTO_LANGUAGE.label}</option>
              </select>
              <p className="hint">
                El idioma en el que hablas en la grabación. Después, en el Estudio, podrás hacer que esta voz hable en
                cualquiera de los idiomas del modelo.
              </p>
            </div>
            <div className="field">
              <label htmlFor={`${formId}-text`}>
                Transcripción de la muestra{' '}
                <span className="muted">{transcriptRequired ? '(obligatoria)' : '(opcional)'}</span>
              </label>
              {previewUrl && (transcriptRequired || speechCut) ? (
                <audio
                  className="player player--compact"
                  controls
                  src={previewUrl}
                  aria-label="Escuchar la muestra tal como se enviará"
                />
              ) : null}
              {tooLong ? (
                <Notice tone={asrReady ? 'info' : 'warn'} title={`La muestra dura más de ${maxRef} s`}>
                  Con muestras de más de {maxRef} s el motor no puede usar una transcripción: elegirá el mejor fragmento
                  de {REF_WINDOW_SECONDS} s y lo transcribirá automáticamente.{' '}
                  {asrReady
                    ? 'No necesitas escribir nada.'
                    : `Para eso necesita la transcripción automática: instálala o vuelve a «Calidad» y activa el recorte a ${REF_WINDOW_SECONDS} s.`}
                </Notice>
              ) : (
                <>
                  <textarea
                    id={`${formId}-text`}
                    rows={4}
                    maxLength={2000}
                    value={details.transcript}
                    onChange={(e) => setDetails({ ...details, transcript: e.target.value, transcriptTouched: true })}
                    aria-describedby={`${formId}-text-hint`}
                    aria-required={transcriptRequired || undefined}
                    aria-invalid={(showDetailErrors && transcriptMissing) || undefined}
                    disabled={busy || transcribing.running}
                    placeholder="Escribe exactamente lo que se dice en la muestra…"
                  />
                  <p id={`${formId}-text-hint`} className={speechCut ? 'hint hint--warn' : 'hint'}>
                    {speechCut
                      ? `La muestra se ha recortado a ${formatSeconds(exported?.seconds ?? REF_WINDOW_SECONDS)}: revisa que la transcripción coincida exactamente con el audio recortado (escúchalo arriba). `
                      : sample?.source === 'record' && details.transcript === READING_SCRIPT
                        ? 'Rellenada con el guion que has leído. Corrígela si te has saltado o cambiado alguna palabra. '
                        : ''}
                    {asrReady
                      ? 'Puedes dejarla vacía y el motor la transcribirá al guardar, o pulsar «Transcribir automáticamente» para revisarla antes.'
                      : asr.state === 'checking'
                        ? 'OmniVoice necesita el texto exacto de la muestra. Comprobando si este equipo puede transcribirla automáticamente…'
                        : 'OmniVoice necesita el texto exacto de la muestra para clonar la voz, y este equipo aún no tiene transcripción automática: escríbela palabra por palabra.'}
                  </p>
                  {showDetailErrors && transcriptMissing ? (
                    <p className="form-error" role="alert">
                      Escribe la transcripción de la muestra (o instala la transcripción automática).
                    </p>
                  ) : null}
                  {asrReady ? (
                    <div className="actions actions--start">
                      <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={() => void onTranscribe()}
                        disabled={busy || transcribing.running || !exported}
                      >
                        {transcribing.running ? <span className="spinner" aria-hidden="true" /> : <Icon name="mic" />}
                        {transcribing.running ? 'Transcribiendo…' : 'Transcribir automáticamente'}
                      </button>
                    </div>
                  ) : null}
                  <div aria-live="polite">
                    {transcribing.running ? (
                      <p className="muted">La primera vez el motor carga Whisper y puede tardar un minuto.</p>
                    ) : null}
                  </div>
                  {transcribing.error ? (
                    <p className="form-error" role="alert">
                      {transcribing.error}
                    </p>
                  ) : null}
                </>
              )}
              {showDetailErrors && blockedTooLong ? (
                <p className="form-error" role="alert">
                  Instala la transcripción automática o vuelve a «Calidad» y activa el recorte a {REF_WINDOW_SECONDS} s.
                </p>
              ) : null}
              {!asrReady ? <AsrOffer asr={asr} /> : null}
            </div>

            {submit.phase === 'creating' ? (
              <Notice tone="info" role="status" title={`Creando la voz… ${formatClock(elapsed)}`}>
                {details.transcript.trim() && !tooLong
                  ? 'Guardando la muestra en el motor.'
                  : 'El motor está transcribiendo la muestra; puede tardar hasta un minuto.'}
              </Notice>
            ) : null}
            {submit.phase === 'registering' ? (
              <Notice tone="info" role="status" title="Registrando el consentimiento…" />
            ) : null}
            {submit.phase === 'create-failed' ? (
              <Notice tone="bad" role="alert" title="No se ha podido crear la voz">
                {submit.error}
              </Notice>
            ) : null}
            {submit.phase === 'register-failed' ? (
              <Notice
                tone="bad"
                role="alert"
                title="La voz se ha creado, pero no se pudo registrar el consentimiento"
                action={
                  <button type="button" className="btn btn--ghost" onClick={() => void registerConsent(submit.profile)}>
                    Reintentar registro
                  </button>
                }
              >
                {submit.error}
              </Notice>
            ) : null}
          </form>
        ) : null}
      </section>

      <div className="wizard-nav">
        <button type="button" className="btn btn--ghost" onClick={goBack} disabled={step === 0 || busy || submit.phase === 'register-failed'}>
          <Icon name="arrowLeft" /> Atrás
        </button>
        {step < STEPS.length - 1 ? (
          <button
            key="next"
            type="button"
            className="btn btn--primary"
            onClick={goNext}
            aria-disabled={!canNext || undefined}
            disabled={step !== 0 && !canNext}
          >
            Continuar <Icon name="arrowRight" />
          </button>
        ) : submit.phase === 'register-failed' ? null : (
          // Distinct key: reusing the "Continuar" node would let the very
          // click that reached this step submit the form.
          <button key="create" type="submit" form={formId} className="btn btn--primary" disabled={busy || !exported}>
            {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="check" />}
            Crear voz
          </button>
        )}
      </div>
    </div>
  )
}
