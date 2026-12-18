import { useEffect, useId, useRef, useState } from 'react'
import { translateLocal } from '../../api/engine'
import { ApiError, errorMessage } from '../../api/http'
import { Icon } from '../../components/Icon'
import { Notice, Spinner } from '../../components/Notice'
import { useElapsed } from '../../hooks/useElapsed'
import { useModelSetup } from '../../hooks/useModelSetup'
import { formatClock } from '../../lib/format'
import { NLLB_REPO, NLLB_SIZE_GB, SOURCE_LANG, nllbTarget, planSegments } from '../../lib/translate'
import { ModelSetupCard, type ModelCopy } from '../setup/ModelCards'

const MAX_SOURCE_CHARS = 5000

const NLLB_COPY: ModelCopy = {
  name: 'NLLB-200',
  sizeGb: NLLB_SIZE_GB,
  installEyebrow: 'Opcional · solo una vez',
  installTitle: 'Instala el traductor local',
  intro: (
    <p>
      El traductor <strong>NLLB-200</strong> de Meta traduce tu texto en español a unos 200 idiomas dentro de tu equipo:
      nada se envía a Internet. Se descarga una vez de Hugging Face. No es necesario para generar voz; solo para traducir.
    </p>
  ),
  licenceWarning:
    'La licencia CC-BY-NC-4.0 de NLLB-200 no permite usar el traductor ni sus traducciones con fines comerciales.',
  licenceEyebrow: 'Traductor local',
  licenceTitle: 'Acepta la licencia del traductor',
  defaultCredit: 'NLLB-200 — Meta AI (No Language Left Behind)',
  outputsNoun: 'las traducciones',
  compact: true,
}

interface Props {
  /** Engine picker name of the output language ("japanese"). */
  outputLanguage: string
  /** Spanish label of the output language ("Japonés"). */
  outputLabel: string
  open: boolean
  onToggle: (open: boolean) => void
  source: string
  onSource: (text: string) => void
  onTranslated: (text: string) => void
  /** Engine reachable. */
  enabled: boolean
  disabled?: boolean
}

type Run =
  | { phase: 'idle' }
  | { phase: 'running'; since: number }
  | { phase: 'done'; failed: number; total: number }
  | { phase: 'error'; message: string }

export function TranslatePanel({
  outputLanguage,
  outputLabel,
  open,
  onToggle,
  source,
  onSource,
  onTranslated,
  enabled,
  disabled,
}: Props) {
  const id = useId()
  const target = nllbTarget(outputLanguage)
  const [unsupported, setUnsupported] = useState<Set<string>>(() => new Set())
  const supported = target !== null && !unsupported.has(target)
  const ms = useModelSetup(NLLB_REPO, enabled && open && supported)
  const [showInstall, setShowInstall] = useState(false)
  const [run, setRun] = useState<Run>({ phase: 'idle' })
  const elapsed = useElapsed(run.phase === 'running' ? run.since : null, 1000)
  const abortRef = useRef<AbortController | null>(null)
  useEffect(() => () => abortRef.current?.abort(), [])
  const latestLang = useRef(outputLanguage)
  useEffect(() => {
    latestLang.current = outputLanguage
  }, [outputLanguage])

  // A new output language starts a fresh run (derived-state reset).
  const [runLang, setRunLang] = useState(outputLanguage)
  if (runLang !== outputLanguage) {
    setRunLang(outputLanguage)
    setRun({ phase: 'idle' })
  }

  const label = outputLabel.toLowerCase()
  const running = run.phase === 'running'

  const onTranslate = async () => {
    if (!target || !source.trim()) return
    const plan = planSegments(source)
    if (!plan.segments.length) return
    const requestedFor = outputLanguage
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setRun({ phase: 'running', since: Date.now() })
    try {
      const rows = await translateLocal(plan.segments, target, SOURCE_LANG, controller.signal)
      // The user picked another language meanwhile: drop this result.
      if (latestLang.current !== requestedFor) return
      const byId = new Map<string, string>()
      let failed = 0
      for (const seg of plan.segments) {
        const row = rows.find((r) => r.id === seg.id)
        // A row with `error` carries the source text back: count it as failed.
        if (!row || row.error || !row.text?.trim()) {
          failed++
          byId.set(seg.id, seg.text)
        } else {
          byId.set(seg.id, row.text)
        }
      }
      if (failed === plan.segments.length) {
        setRun({ phase: 'error', message: 'El traductor no ha devuelto ningún fragmento traducido. Inténtalo de nuevo.' })
        return
      }
      onTranslated(plan.join(byId, target))
      setRun({ phase: 'done', failed, total: plan.segments.length })
    } catch (err) {
      if (controller.signal.aborted) return
      if (err instanceof ApiError && err.code === 'unsupported_translation_language') {
        setUnsupported((s) => new Set(s).add(target))
        setRun({ phase: 'idle' })
        return
      }
      if (err instanceof ApiError && err.status === 403 && err.code === 'model_licence_required') {
        setRun({ phase: 'idle' })
        void ms.refresh()
        return
      }
      setRun({ phase: 'error', message: errorMessage(err) })
    }
  }

  return (
    <section className="translate" aria-labelledby={`${id}-toggle`}>
      <button
        id={`${id}-toggle`}
        type="button"
        className="translate__toggle"
        aria-expanded={open}
        aria-controls={`${id}-body`}
        onClick={() => onToggle(!open)}
      >
        <Icon name="globe" />
        <span>
          <strong>Escribir en español y traducir</strong>
          <small className="muted">
            {supported ? `Traducción local a ${label}, sin Internet` : `No disponible para ${label}`}
          </small>
        </span>
        <Icon name="chevron" size={16} />
      </button>

      {open ? (
        <div id={`${id}-body`} className="translate__body">
          {!supported ? (
            <Notice tone="info" title="Traducción no disponible">
              El traductor local no admite este idioma; escribe el texto directamente en {label} en el cuadro de arriba.
            </Notice>
          ) : (
            <>
              <div className="field">
                <div className="field__labelrow">
                  <label htmlFor={`${id}-src`}>Texto en español</label>
                  <span className="counter">
                    {source.length.toLocaleString('es-ES')} / {MAX_SOURCE_CHARS.toLocaleString('es-ES')}
                  </span>
                </div>
                <textarea
                  id={`${id}-src`}
                  lang="es"
                  rows={4}
                  maxLength={MAX_SOURCE_CHARS}
                  value={source}
                  onChange={(e) => onSource(e.target.value)}
                  placeholder="Escribe aquí en español; el texto traducido aparecerá en el cuadro de arriba para que lo revises."
                  disabled={disabled || running}
                />
              </div>

              {ms.setup === 'unknown' ? <Spinner label="Comprobando el traductor local…" /> : null}

              {ms.setup === 'error' ? (
                <Notice
                  tone="bad"
                  role="alert"
                  title="No se ha podido comprobar el traductor"
                  action={
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => void ms.refresh()}>
                      Reintentar
                    </button>
                  }
                >
                  {ms.setupError}
                </Notice>
              ) : null}

              {ms.setup === 'missing' && !showInstall ? (
                <div className="actions actions--start">
                  <button type="button" className="btn btn--ghost" onClick={() => setShowInstall(true)}>
                    <Icon name="download" /> Instalar traductor local (2,4 GB, CC-BY-NC)
                  </button>
                </div>
              ) : null}
              {(ms.setup === 'missing' && showInstall) || ms.setup === 'installing' || ms.setup === 'licence' ? (
                <ModelSetupCard ms={ms} copy={NLLB_COPY} />
              ) : null}

              {ms.setup === 'ready' ? (
                <div className="actions actions--start">
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => void onTranslate()}
                    disabled={disabled || running || !source.trim()}
                  >
                    {running ? <span className="spinner" aria-hidden="true" /> : <Icon name="globe" />}
                    {running ? 'Traduciendo…' : `Traducir a ${label}`}
                  </button>
                </div>
              ) : null}

              <div aria-live="polite">
                {running ? (
                  <p className="muted">
                    Traduciendo… {formatClock(elapsed)}. La primera traducción carga el modelo y puede tardar unos 30
                    segundos.
                  </p>
                ) : null}
                {run.phase === 'done' ? (
                  run.failed ? (
                    <Notice tone="warn" title="Traducción parcial">
                      {run.failed} de {run.total} fragmentos no se pudieron traducir y se han dejado en español. Revísalos
                      en el cuadro de texto.
                    </Notice>
                  ) : (
                    <p className="hint">
                      <Icon name="check" size={14} /> Traducido. Revisa el texto de arriba antes de generar.
                    </p>
                  )
                ) : null}
              </div>
              {run.phase === 'error' ? (
                <Notice tone="bad" role="alert" title="No se ha podido traducir">
                  {run.message}
                </Notice>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </section>
  )
}
