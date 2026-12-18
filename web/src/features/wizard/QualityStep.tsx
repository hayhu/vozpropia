import { Icon } from '../../components/Icon'
import { Notice, Spinner } from '../../components/Notice'
import { Waveform } from '../../components/Waveform'
import { useObjectUrl } from '../../hooks/useObjectUrl'
import { REF_WINDOW_SECONDS, type Level, type ProcessedSample } from '../../lib/audio'
import { formatSeconds } from '../../lib/format'

export interface QualityOptions {
  trimSilence: boolean
  /** Cut samples longer than the engine limit to REF_WINDOW_SECONDS. */
  limitLong: boolean
}

interface Props {
  processed: ProcessedSample | null
  error: string | null
  options: QualityOptions
  onOptions: (next: QualityOptions) => void
  exported: { wav: Blob; seconds: number } | null
  /** The sample (as it would be sent) exceeds the engine's transcript limit. */
  longSample: boolean
  maxRefSeconds: number
  onBack: () => void
}

const LEVEL_TEXT: Record<Level, string> = { ok: 'Correcto', warn: 'Revisar', bad: 'Bloquea' }

export function QualityStep({ processed, error, options, onOptions, exported, longSample, maxRefSeconds, onBack }: Props) {
  const previewUrl = useObjectUrl(exported?.wav)

  if (error) {
    return (
      <Notice
        tone="bad"
        title="No se ha podido analizar la muestra"
        role="alert"
        action={
          <button type="button" className="btn btn--ghost" onClick={onBack}>
            Cambiar muestra
          </button>
        }
      >
        {error}
      </Notice>
    )
  }
  if (!processed) return <Spinner label="Analizando la muestra…" />

  const a = processed.analysis
  const total = a.totalSeconds || 1
  const keepFrom = options.trimSilence ? a.trimStart / total : 0
  const keepToRaw = options.trimSilence ? a.trimEnd / total : 1
  const keepTo =
    longSample && options.limitLong ? Math.min(keepToRaw, keepFrom + REF_WINDOW_SECONDS / total) : keepToRaw
  const okCount = a.criteria.filter((c) => c.level === 'ok').length

  return (
    <div className="stack">
      <div className="quality-summary" role="status">
        {a.blocking ? (
          <Notice tone="bad" title="Esta muestra no sirve para clonar">
            Corrige los puntos marcados en rojo: vuelve a grabar o elige otro archivo.
          </Notice>
        ) : okCount === a.criteria.length ? (
          <Notice tone="ok" title="¡Muestra excelente!">
            Cumple todos los criterios. Puedes continuar.
          </Notice>
        ) : (
          <Notice tone="warn" title="Muestra aceptable, con margen de mejora">
            Puedes continuar, pero si sigues los consejos el clon se parecerá más.
          </Notice>
        )}
      </div>

      <div className="wave-box">
        <Waveform
          peaks={processed.peaks}
          keepFrom={keepFrom}
          keepTo={keepTo}
          label={`Forma de onda de la muestra: ${formatSeconds(a.totalSeconds)} en total, ${formatSeconds(a.speechSeconds)} de voz`}
        />
        <div className="wave-box__legend muted">
          <span>
            <span className="legend-swatch legend-swatch--accent" aria-hidden="true" /> Se usará
          </span>
          <span>
            <span className="legend-swatch" aria-hidden="true" /> Se descarta
          </span>
          <span className="wave-box__total">{formatSeconds(a.totalSeconds)}</span>
        </div>
      </div>

      <ul className="criteria" aria-label="Criterios de calidad">
        {a.criteria.map((c) => (
          <li key={c.id} className={`criterion criterion--${c.level}`}>
            <span className="criterion__light" aria-hidden="true" />
            <div className="criterion__body">
              <p className="criterion__head">
                <strong>{c.label}</strong>
                <span className="criterion__value">{c.value}</span>
                <span className={`badge badge--${c.level === 'ok' ? 'ok' : c.level === 'warn' ? 'warn' : 'bad'}`}>
                  {LEVEL_TEXT[c.level]}
                </span>
              </p>
              <p className="criterion__advice">{c.advice}</p>
            </div>
          </li>
        ))}
      </ul>

      <fieldset className="options">
        <legend>Preparación automática</legend>
        <label className="check">
          <input
            type="checkbox"
            checked={options.trimSilence}
            onChange={(e) => onOptions({ ...options, trimSilence: e.target.checked })}
          />
          <span>Recortar los silencios del principio y del final</span>
        </label>
        {longSample ? (
          <>
            <label className="check">
              <input
                type="checkbox"
                checked={options.limitLong}
                onChange={(e) => onOptions({ ...options, limitLong: e.target.checked })}
              />
              <span>
                Recortar a los primeros {REF_WINDOW_SECONDS} segundos de voz (recomendado: con más de {maxRefSeconds} s el
                motor no puede usar la transcripción)
              </span>
            </label>
            {!options.limitLong ? (
              <p className="hint hint--warn">
                Sin recorte, el motor elegirá el mejor fragmento de {REF_WINDOW_SECONDS} s por su cuenta y necesitará la
                transcripción automática instalada.
              </p>
            ) : null}
          </>
        ) : null}
        <p className="hint">
          La muestra se convierte en tu navegador a WAV mono de 16 bits, a su frecuencia original, antes de enviarla al
          motor local.
        </p>
      </fieldset>

      {previewUrl && exported ? (
        <div className="stack-sm">
          <p className="label-like">
            <Icon name="play" size={14} /> Así se enviará ({formatSeconds(exported.seconds)})
          </p>
          <audio className="player" controls src={previewUrl} aria-label="Escuchar la muestra preparada" />
        </div>
      ) : (
        <Spinner label="Preparando el audio…" />
      )}
    </div>
  )
}
