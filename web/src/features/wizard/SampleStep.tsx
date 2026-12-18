import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Icon } from '../../components/Icon'
import { useObjectUrl } from '../../hooks/useObjectUrl'
import { ACCEPT_ATTR, checkUpload } from '../../lib/audio'
import { formatBytes } from '../../lib/format'
import { Recorder } from './Recorder'

export interface Sample {
  id: number
  blob: Blob
  source: 'record' | 'upload'
  fileName: string
}

type Tab = 'record' | 'upload'

interface Props {
  sample: Sample | null
  onSample: (blob: Blob, source: Sample['source'], fileName: string) => void
  onClear: () => void
}

function Uploader({ onFile }: { onFile: (file: File) => void }) {
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputId = useId()

  const [checking, setChecking] = useState(false)

  const take = async (file: File | undefined) => {
    if (!file) return
    setChecking(true)
    const problem = await checkUpload(file)
    setChecking(false)
    setError(problem)
    if (!problem) onFile(file)
  }

  return (
    <div className="stack-sm">
      <label
        htmlFor={inputId}
        className={dragging ? 'dropzone is-dragging' : 'dropzone'}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          void take(e.dataTransfer.files[0])
        }}
      >
        <input
          id={inputId}
          className="visually-hidden"
          type="file"
          accept={ACCEPT_ATTR}
          onChange={(e) => {
            void take(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <Icon name="upload" size={28} />
        <span className="dropzone__title">Arrastra aquí un archivo de audio o pulsa para elegirlo</span>
        <span className="muted">WAV, MP3, M4A, OGG, WEBM o FLAC · hasta 25 MB y 5 min · una sola persona hablando · idealmente 6–15 s</span>
      </label>
      {checking ? <p className="muted" role="status">Comprobando el archivo…</p> : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function SampleStep({ sample, onSample, onClear }: Props) {
  const [tab, setTab] = useState<Tab>(sample?.source ?? 'record')
  const url = useObjectUrl(sample?.blob)
  const tabsId = useId()
  const recordTab = useRef<HTMLButtonElement>(null)
  const uploadTab = useRef<HTMLButtonElement>(null)

  const onTabKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const next: Tab = tab === 'record' ? 'upload' : 'record'
    setTab(next)
    ;(next === 'record' ? recordTab : uploadTab).current?.focus()
  }

  if (sample && url) {
    return (
      <div className="stack">
        <div className="sample-ready">
          <span className="sample-ready__icon">
            <Icon name="check" size={22} />
          </span>
          <div className="sample-ready__body">
            <p className="sample-ready__title">
              {sample.source === 'record' ? 'Grabación lista' : `Archivo listo: ${sample.fileName}`}
            </p>
            <p className="muted">{formatBytes(sample.blob.size)} · escúchala antes de continuar.</p>
          </div>
        </div>
        <audio className="player" controls src={url} aria-label="Escuchar la muestra" />
        <div className="actions actions--start">
          <button type="button" className="btn btn--ghost" onClick={onClear}>
            <Icon name="redo" />
            {sample.source === 'record' ? 'Repetir la grabación' : 'Elegir otro archivo'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="stack">
      <div className="tabs" role="tablist" aria-label="Cómo quieres aportar la muestra">
        <button
          ref={recordTab}
          type="button"
          role="tab"
          id={`${tabsId}-rec`}
          aria-selected={tab === 'record'}
          aria-controls={`${tabsId}-rec-panel`}
          tabIndex={tab === 'record' ? 0 : -1}
          className="tabs__tab"
          onClick={() => setTab('record')}
          onKeyDown={onTabKey}
        >
          <Icon name="mic" /> Grabar
        </button>
        <button
          ref={uploadTab}
          type="button"
          role="tab"
          id={`${tabsId}-up`}
          aria-selected={tab === 'upload'}
          aria-controls={`${tabsId}-up-panel`}
          tabIndex={tab === 'upload' ? 0 : -1}
          className="tabs__tab"
          onClick={() => setTab('upload')}
          onKeyDown={onTabKey}
        >
          <Icon name="upload" /> Subir archivo
        </button>
      </div>
      {tab === 'record' ? (
        <div role="tabpanel" id={`${tabsId}-rec-panel`} aria-labelledby={`${tabsId}-rec`}>
          <Recorder onRecorded={(blob) => onSample(blob, 'record', 'grabacion')} />
        </div>
      ) : (
        <div role="tabpanel" id={`${tabsId}-up-panel`} aria-labelledby={`${tabsId}-up`}>
          <Uploader onFile={(file) => onSample(file, 'upload', file.name)} />
        </div>
      )}
    </div>
  )
}
