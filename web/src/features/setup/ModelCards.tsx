import { useEffect, useState, type ReactNode } from 'react'
import { getLicenceDetails } from '../../api/engine'
import { ApiError, errorMessage } from '../../api/http'
import type { LicenceDetails } from '../../api/types'
import { Icon } from '../../components/Icon'
import { Notice } from '../../components/Notice'
import type { ModelSetup } from '../../hooks/useModelSetup'
import { formatBytes, formatGb, formatNumber } from '../../lib/format'

/** Product copy for one installable model; the cards are otherwise generic. */
export interface ModelCopy {
  /** "OmniVoice" / "NLLB-200". */
  name: string
  /** Fallback when /models has no size. */
  sizeGb: number
  /**
   * Shown instead of the catalogue size when that is known to be low (the
   * real download can be larger). The install job's byte count wins.
   */
  sizeLabel?: string
  installTitle: string
  installEyebrow: string
  intro: ReactNode
  /** Why the licence matters for this model. */
  licenceWarning: ReactNode
  licenceEyebrow: string
  licenceTitle: string
  /** Bullet shown for the "credit" line when the engine gives none. */
  defaultCredit: string
  /** What the licence protects ("los audios generados" / "las traducciones"). */
  outputsNoun: string
  extraBullet?: ReactNode
  compact?: boolean
  /** Default true; false for permissively licensed models (e.g. MIT). */
  nonCommercial?: boolean
}

export function InstallCard({ ms, copy }: { ms: ModelSetup; copy: ModelCopy }) {
  const { model, installJob, install, repoId } = ms
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const failed = installJob?.state === 'failed' ? installJob : null
  // The engine recomputes this on every poll (every 2 s while failed).
  const waitLeft = failed?.retry_after_seconds ?? 0

  const sizeText = installJob?.total_bytes
    ? formatBytes(installJob.total_bytes)
    : (copy.sizeLabel ?? formatGb(model?.size_gb ?? copy.sizeGb))
  const licence = model?.license_info?.license ?? (copy.nonCommercial === false ? '' : 'CC-BY-NC (uso no comercial)')
  const nonCommercial = copy.nonCommercial !== false

  const onInstall = async () => {
    setBusy(true)
    setError(null)
    try {
      await install()
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 429
          ? 'La instalación falló hace poco y el motor pide esperar antes de reintentar. Revisa tu conexión y vuelve a probar en unos minutos.'
          : errorMessage(err),
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={copy.compact ? 'setup-card setup-card--compact' : 'card setup-card'}>
      <div className="setup-card__head">
        <span className="gate__icon gate__icon--accent">
          <Icon name="download" size={26} />
        </span>
        <div>
          <p className="eyebrow">{copy.installEyebrow}</p>
          <h2>{copy.installTitle}</h2>
        </div>
      </div>
      <div>{copy.intro}</div>
      <dl className="facts">
        <div>
          <dt>Tamaño de descarga</dt>
          <dd>{sizeText}</dd>
        </div>
        <div>
          <dt>Licencia de los pesos</dt>
          <dd>
            {nonCommercial ? <span className="badge badge--warn">No comercial</span> : null} {licence}
          </dd>
        </div>
        <div>
          <dt>Modelo</dt>
          <dd>
            <code>{repoId}</code>
          </dd>
        </div>
      </dl>
      {nonCommercial ? (
        <Notice tone="warn" title="Solo para uso no comercial">
          {copy.licenceWarning}
        </Notice>
      ) : (
        <p className="hint">{copy.licenceWarning}</p>
      )}
      {failed ? (
        <Notice tone="bad" title="La última descarga falló" role="alert">
          {failed.error ? <p>{failed.error}</p> : null}
          {waitLeft > 0 ? <p>Podrás reintentarlo en {waitLeft} s.</p> : <p>Comprueba tu conexión y vuelve a intentarlo.</p>}
        </Notice>
      ) : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="actions">
        <button type="button" className="btn btn--primary btn--lg" onClick={onInstall} disabled={busy || waitLeft > 0}>
          {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="download" />}
          Descargar e instalar ({sizeText})
        </button>
      </div>
    </div>
  )
}

export function InstallProgress({ ms, copy }: { ms: ModelSetup; copy: ModelCopy }) {
  const { installJob, model } = ms
  const job = installJob && installJob.state !== 'failed' ? installJob : null
  const total = job?.total_bytes || (model?.size_gb ?? copy.sizeGb) * 1024 ** 3
  const done = job?.bytes_done ?? 0
  const pct = job ? Math.min(100, Math.round((done / total) * 100)) : null
  const eta = job?.eta_seconds
  return (
    <div className={copy.compact ? 'setup-card setup-card--compact' : 'card setup-card'}>
      <div className="setup-card__head">
        <span className="gate__icon gate__icon--accent">
          <span className="spinner spinner--lg" aria-hidden="true" />
        </span>
        <div>
          <p className="eyebrow">Instalando</p>
          <h2>{job ? `Descargando ${copy.name}…` : 'Verificando la instalación…'}</h2>
        </div>
      </div>
      <div
        className={pct === null ? 'progress is-indeterminate' : 'progress'}
        role="progressbar"
        aria-label={`Progreso de la descarga de ${copy.name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct ?? undefined}
      >
        <span className="progress__bar" style={{ width: pct === null ? undefined : `${pct}%` }} />
      </div>
      <p className="muted" aria-live="polite">
        {job ? (
          <>
            {pct} % · {formatBytes(done)} de {formatBytes(total)}
            {job.rate ? ` · ${formatNumber(job.rate / 1024 ** 2)} MB/s` : ''}
            {eta ? ` · quedan ~${Math.max(1, Math.round(eta / 60))} min` : ''}
            {job.state === 'cancelling' ? ' · cancelando…' : ''}
          </>
        ) : (
          'La descarga ha terminado; comprobando que todos los ficheros están completos.'
        )}
      </p>
      <p className="hint">Puedes seguir usando la aplicación: la descarga continúa en segundo plano.</p>
    </div>
  )
}

export function LicenceCard({ ms, copy }: { ms: ModelSetup; copy: ModelCopy }) {
  const { acceptance, accept, repoId } = ms
  const [details, setDetails] = useState<LicenceDetails | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    getLicenceDetails(repoId)
      .then((d) => {
        if (alive) setDetails(d)
      })
      .catch(() => {
        /* the summary below is enough */
      })
    return () => {
      alive = false
    }
  }, [repoId, acceptance?.fingerprint])

  const info = details?.info
  const onAccept = async () => {
    setBusy(true)
    setError(null)
    try {
      await accept()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={copy.compact ? 'setup-card setup-card--compact' : 'card setup-card'}>
      <div className="setup-card__head">
        <span className="gate__icon gate__icon--accent">
          <Icon name="shield" size={26} />
        </span>
        <div>
          <p className="eyebrow">{copy.licenceEyebrow}</p>
          <h2>{copy.licenceTitle}</h2>
        </div>
      </div>
      {acceptance?.state === 'terms_updated' ? (
        <Notice tone="warn" title="Las condiciones han cambiado">
          La licencia se ha actualizado desde que la aceptaste. Revísala de nuevo.
        </Notice>
      ) : null}
      <p>
        Los pesos de <strong>{copy.name}</strong> se publican con licencia{' '}
        <strong>{acceptance?.license ?? info?.license ?? 'CC-BY-NC'}</strong>. En resumen:
      </p>
      <ul className="licence-list">
        <li>
          <Icon name="check" /> Puedes usarlo para fines personales, educativos y de investigación.
        </li>
        <li>
          <Icon name="close" /> No puedes usar el modelo ni {copy.outputsNoun} con fines comerciales.
        </li>
        <li>
          <Icon name="check" /> Debes reconocer la autoría: {info?.credit ?? copy.defaultCredit}.
        </li>
        {copy.extraBullet ? <li>{copy.extraBullet}</li> : null}
      </ul>
      {info?.notes ? (
        <details className="details">
          <summary>Notas técnicas del registro de licencias (en inglés)</summary>
          <p className="muted">{info.notes}</p>
        </details>
      ) : null}
      {info?.source_url ? (
        <p>
          <a href={info.source_url} target="_blank" rel="noopener noreferrer">
            Leer la ficha original del modelo
          </a>{' '}
          <span className="muted">(se abre en una pestaña nueva, requiere Internet)</span>
        </p>
      ) : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="actions">
        <button type="button" className="btn btn--primary btn--lg" onClick={onAccept} disabled={busy || !acceptance}>
          {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="check" />}
          Acepto la licencia (uso no comercial)
        </button>
      </div>
    </div>
  )
}

/** The right card for the model's current setup state (null when ready). */
export function ModelSetupCard({ ms, copy }: { ms: ModelSetup; copy: ModelCopy }) {
  if (ms.setup === 'missing') return <InstallCard ms={ms} copy={copy} />
  if (ms.setup === 'installing') return <InstallProgress ms={ms} copy={copy} />
  if (ms.setup === 'licence') return <LicenceCard ms={ms} copy={copy} />
  return null
}
