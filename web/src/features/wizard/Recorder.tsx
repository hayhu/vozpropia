import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import { formatClock } from '../../lib/format'
import { READING_SCRIPT } from '../../lib/scripts'

const MAX_SECONDS = 30
const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']

type Phase = 'idle' | 'requesting' | 'recording' | 'error'

function pickMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m))
}

function micErrorMessage(err: unknown): string {
  const name = err instanceof DOMException ? err.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'El navegador no tiene permiso para usar el micrófono. Pulsa el icono del candado en la barra de direcciones, permite el micrófono y vuelve a intentarlo.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return 'No se ha encontrado ningún micrófono. Conecta uno o usa la pestaña «Subir archivo».'
  if (name === 'NotReadableError')
    return 'El micrófono está ocupado por otra aplicación (videollamada, grabadora…). Ciérrala y vuelve a probar.'
  return 'No se ha podido acceder al micrófono.'
}

interface Props {
  onRecorded: (blob: Blob) => void
}

export function Recorder({ onRecorded }: Props) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState<string | null>(null)
  const [seconds, setSeconds] = useState(0)
  const meterRef = useRef<HTMLSpanElement>(null)
  const cleanupRef = useRef<(() => void) | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  // False once unmounted: a permission prompt answered after leaving the step
  // must not open the microphone or report a recording.
  const aliveRef = useRef(true)

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
      cleanupRef.current?.()
    }
  }, [])

  const supported = typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

  const start = async () => {
    setError(null)
    setPhase('requesting')
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true, channelCount: 1 },
      })
    } catch (err) {
      if (!aliveRef.current) return
      setError(micErrorMessage(err))
      setPhase('error')
      return
    }
    if (!aliveRef.current) {
      stream.getTracks().forEach((t) => t.stop())
      return
    }

    const mimeType = pickMime()
    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
    } catch {
      stream.getTracks().forEach((t) => t.stop())
      setError('Este navegador no puede grabar audio del micrófono. Usa la pestaña «Subir archivo».')
      setPhase('error')
      return
    }
    const chunks: Blob[] = []
    const audioCtx = new AudioContext()
    const source = audioCtx.createMediaStreamSource(stream)
    const analyser = audioCtx.createAnalyser()
    analyser.fftSize = 2048
    source.connect(analyser)
    const buf = new Float32Array(analyser.fftSize)
    const startedAt = performance.now()
    let raf = 0
    let lastSecond = -1

    const loop = () => {
      analyser.getFloatTimeDomainData(buf)
      let sum = 0
      let peak = 0
      for (let i = 0; i < buf.length; i++) {
        sum += buf[i] * buf[i]
        const a = Math.abs(buf[i])
        if (a > peak) peak = a
      }
      const db = 20 * Math.log10(Math.sqrt(sum / buf.length) || 1e-6)
      const pct = Math.max(0, Math.min(100, ((db + 60) / 60) * 100))
      const meter = meterRef.current
      if (meter) {
        meter.style.width = `${pct}%`
        meter.dataset.hot = peak >= 0.98 ? 'true' : 'false'
        meter.parentElement?.setAttribute('aria-valuenow', String(Math.round(pct)))
      }
      const elapsed = (performance.now() - startedAt) / 1000
      const whole = Math.floor(elapsed)
      if (whole !== lastSecond) {
        lastSecond = whole
        setSeconds(elapsed)
      }
      if (elapsed >= MAX_SECONDS && recorder.state === 'recording') recorder.stop()
      raf = requestAnimationFrame(loop)
    }

    const cleanup = () => {
      cancelAnimationFrame(raf)
      stream.getTracks().forEach((t) => t.stop())
      void audioCtx.close().catch(() => undefined)
      cleanupRef.current = null
    }
    cleanupRef.current = () => {
      recorder.onstop = null
      if (recorder.state !== 'inactive') recorder.stop()
      cleanup()
    }

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data)
    }
    recorder.onstop = () => {
      cleanup()
      recorderRef.current = null
      setPhase('idle')
      setSeconds(0)
      const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' })
      if (blob.size > 0) onRecorded(blob)
    }
    recorderRef.current = recorder
    try {
      recorder.start(250)
    } catch {
      recorder.onstop = null
      cleanup()
      recorderRef.current = null
      setError('No se ha podido empezar a grabar. Vuelve a intentarlo o usa la pestaña «Subir archivo».')
      setPhase('error')
      return
    }
    setSeconds(0)
    setPhase('recording')
    raf = requestAnimationFrame(loop)
  }

  const stop = () => {
    const rec = recorderRef.current
    if (rec && rec.state === 'recording') rec.stop()
  }

  const recording = phase === 'recording'

  return (
    <div className="recorder">
      <div className="script-card">
        <p className="eyebrow">Lee este texto en voz alta, con tu tono natural</p>
        <p className="script-card__text" lang="es">
          {READING_SCRIPT}
        </p>
        <p className="hint">
          Consejos: habitación silenciosa, micrófono a un palmo de la boca, sin música de fondo. Leerlo lleva unos 12–15 segundos.
        </p>
      </div>

      {!supported ? (
        <p className="form-error" role="alert">
          Este navegador no permite grabar audio. Usa Chrome, Edge o Firefox, o sube un archivo.
        </p>
      ) : (
        <div className="recorder__controls">
          <button
            type="button"
            className={recording ? 'rec-btn is-recording' : 'rec-btn'}
            onClick={recording ? stop : () => void start()}
            disabled={phase === 'requesting'}
            aria-label={recording ? 'Detener la grabación' : 'Empezar a grabar'}
          >
            <Icon name={recording ? 'stop' : 'mic'} size={28} />
          </button>
          <div className="recorder__status">
            <p className="recorder__clock" aria-live="off">
              {formatClock(seconds)}
              <span className="muted"> / {formatClock(MAX_SECONDS)}</span>
            </p>
            <div
              className="meter"
              role="meter"
              aria-label="Nivel del micrófono"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={0}
            >
              <span ref={meterRef} className="meter__bar" />
            </div>
            <p className="muted" role="status">
              {phase === 'requesting'
                ? 'Esperando permiso del micrófono…'
                : recording
                  ? 'Grabando… pulsa el botón para terminar.'
                  : 'Pulsa el botón de grabar y empieza a leer.'}
            </p>
          </div>
        </div>
      )}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
