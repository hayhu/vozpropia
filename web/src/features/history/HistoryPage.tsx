import { useCallback, useEffect, useMemo, useState } from 'react'
import { deleteHistory, historyAudioUrl, listHistory, setHistoryStarred } from '../../api/engine'
import { errorMessage } from '../../api/http'
import type { HistoryItem } from '../../api/types'
import { Icon } from '../../components/Icon'
import { ConfirmDialog } from '../../components/Modal'
import { EmptyState, Notice, Spinner } from '../../components/Notice'
import { useProfiles } from '../../hooks/useProfiles'
import { downloadName, formatDateTime, formatSeconds, fromEpoch } from '../../lib/format'
import { languageLabel } from '../../lib/languages'
import { ROUTES } from '../../lib/router'
import { SetupBanner } from '../setup/SetupPanel'

const isStarred = (h: HistoryItem) => h.starred === true || h.starred === 1

export function HistoryPage() {
  const { profiles } = useProfiles()
  const [items, setItems] = useState<HistoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [onlyStarred, setOnlyStarred] = useState(false)
  const [deleting, setDeleting] = useState<HistoryItem | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [announce, setAnnounce] = useState('')

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      setItems(await listHistory())
      setError(null)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let alive = true
    listHistory().then(
      (list) => {
        if (!alive) return
        setItems(list)
        setError(null)
        setLoading(false)
      },
      (err: unknown) => {
        if (!alive) return
        setError(errorMessage(err))
        setLoading(false)
      },
    )
    return () => {
      alive = false
    }
  }, [])

  const names = useMemo(() => new Map(profiles.map((p) => [p.id, p.name])), [profiles])
  const voiceName = (h: HistoryItem) => (h.profile_id ? names.get(h.profile_id) ?? null : null)
  const shown = onlyStarred ? items.filter(isStarred) : items

  const toggleStar = async (h: HistoryItem) => {
    const next = !isStarred(h)
    setItems((list) => list.map((x) => (x.id === h.id ? { ...x, starred: next } : x)))
    try {
      await setHistoryStarred(h.id, next)
      setAnnounce(next ? 'Marcada como destacada.' : 'Ya no está destacada.')
    } catch (err) {
      setItems((list) => list.map((x) => (x.id === h.id ? { ...x, starred: !next } : x)))
      setError(errorMessage(err))
    }
  }

  const onDelete = async () => {
    if (!deleting) return
    setBusy(true)
    setActionError(null)
    try {
      await deleteHistory(deleting.id)
      setItems((list) => list.filter((x) => x.id !== deleting.id))
      setDeleting(null)
      setAnnounce('Locución borrada.')
    } catch (err) {
      setActionError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <div className="page__head page__head--row">
        <div>
          <h1 tabIndex={-1}>Historial</h1>
          <p className="muted">Las 50 locuciones más recientes y todas las destacadas.</p>
        </div>
        <label className="switch">
          <input type="checkbox" checked={onlyStarred} onChange={(e) => setOnlyStarred(e.target.checked)} />
          <span>Solo destacadas</span>
        </label>
      </div>
      <SetupBanner />
      <p className="visually-hidden" role="status" aria-live="polite">
        {announce}
      </p>

      {error ? (
        <Notice
          tone="bad"
          role="alert"
          title="No se ha podido cargar el historial"
          action={
            <button type="button" className="btn btn--ghost" onClick={() => void reload()}>
              Reintentar
            </button>
          }
        >
          {error}
        </Notice>
      ) : null}

      {loading && !items.length ? <Spinner label="Cargando historial…" /> : null}

      {!loading && !error && shown.length === 0 ? (
        <EmptyState
          icon="clock"
          title={onlyStarred ? 'No hay locuciones destacadas' : 'Todavía no has generado ninguna locución'}
          action={
            onlyStarred ? undefined : (
              <a className="btn btn--primary" href={`#${ROUTES.studio}`}>
                <Icon name="sparkle" /> Ir al Estudio
              </a>
            )
          }
        >
          {onlyStarred
            ? 'Marca con la estrella las que quieras conservar: no se borran al superar las 50 más recientes.'
            : 'Cuando generes audio en el Estudio aparecerá aquí para escucharlo o descargarlo de nuevo.'}
        </EmptyState>
      ) : null}

      {shown.length ? (
        <ul className="history">
          {shown.map((h) => {
            const name = voiceName(h)
            const starred = isStarred(h)
            const url = historyAudioUrl(h.id)
            return (
              <li key={h.id} className="card history__item">
                <div className="history__main">
                  <p className="history__text" title={h.text}>
                    {h.text}
                    {h.text_truncated ? '…' : ''}
                  </p>
                  <p className="history__meta muted">
                    <span className={name ? undefined : 'is-missing'}>{name ?? 'voz eliminada'}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{formatDateTime(h.created_at)}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{formatSeconds(h.duration_seconds)}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="history__lang">
                      <Icon name="globe" size={13} />
                      <span className="visually-hidden">Idioma de salida: </span>
                      {languageLabel(h.language)}
                    </span>
                  </p>
                  <audio className="player player--compact" controls preload="none" src={url} aria-label={`Escuchar locución del ${formatDateTime(h.created_at)}`} />
                </div>
                <div className="history__actions">
                  <button
                    type="button"
                    className={starred ? 'icon-btn is-starred' : 'icon-btn'}
                    onClick={() => void toggleStar(h)}
                    aria-pressed={starred}
                    aria-label="Destacar"
                    title={starred ? 'Quitar de destacadas' : 'Destacar'}
                  >
                    <Icon name="star" />
                  </button>
                  <a
                    className="icon-btn"
                    href={url}
                    download={downloadName(name ?? 'voz', fromEpoch(h.created_at) ?? new Date())}
                    aria-label="Descargar WAV"
                    title="Descargar WAV"
                  >
                    <Icon name="download" />
                  </a>
                  <button
                    type="button"
                    className="icon-btn icon-btn--danger"
                    onClick={() => {
                      setActionError(null)
                      setDeleting(h)
                    }}
                    aria-label="Borrar locución"
                    title="Borrar"
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        title="¿Borrar esta locución?"
        message={<p>Se borrará el audio generado del historial y del disco. Esta acción no se puede deshacer.</p>}
        confirmLabel="Borrar"
        danger
        busy={busy}
        error={actionError}
        onConfirm={() => void onDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}
