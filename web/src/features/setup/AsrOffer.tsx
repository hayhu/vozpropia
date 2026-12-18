import { useState } from 'react'
import { ASR_SIZE_GB } from '../../api/engine'
import { errorMessage } from '../../api/http'
import { Icon } from '../../components/Icon'
import { Notice } from '../../components/Notice'
import type { Asr } from '../../hooks/useAsr'
import { ModelSetupCard, type ModelCopy } from './ModelCards'

export const ASR_LABEL = 'Transcripción automática (Whisper large-v3-turbo, 1,6 GB, MIT)'

const ASR_COPY: ModelCopy = {
  name: 'Whisper large-v3-turbo',
  sizeGb: ASR_SIZE_GB,
  installEyebrow: 'Opcional · solo una vez',
  installTitle: 'Instala la transcripción automática',
  intro: (
    <p>
      <strong>Whisper large-v3-turbo</strong> (OpenAI, licencia MIT) escucha tu muestra y escribe lo que dices, dentro
      de tu equipo. Con él puedes dejar la transcripción vacía o rellenarla con un clic. Se descarga una vez de Hugging
      Face; al terminar, VozPropia lo activa en el motor.
    </p>
  ),
  licenceWarning: 'Whisper usa la licencia MIT, que permite cualquier uso; la limitación no comercial viene de OmniVoice.',
  licenceEyebrow: 'Transcripción automática',
  licenceTitle: 'Acepta la licencia de Whisper',
  defaultCredit: 'OpenAI — Whisper',
  outputsNoun: 'las transcripciones',
  compact: true,
  nonCommercial: false,
}

/**
 * Offers to install or activate the engine's speech recognizer. Renders
 * nothing once it is ready.
 */
export function AsrOffer({ asr }: { asr: Asr }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (asr.state === 'ready' || asr.state === 'checking') return null

  if (asr.state === 'error') {
    return (
      <Notice
        tone="warn"
        title="No se ha podido comprobar la transcripción automática"
        action={
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => void asr.refresh()}>
            Reintentar
          </button>
        }
      >
        {asr.error}
      </Notice>
    )
  }

  const activate = async () => {
    setBusy(true)
    setError(null)
    try {
      await asr.activate()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (asr.state === 'inactive') {
    return (
      <div className="stack-sm">
        <p className="hint">Whisper ya está instalado, pero el motor usa otro reconocedor de voz.</p>
        <div className="actions actions--start">
          <button type="button" className="btn btn--ghost" onClick={() => void activate()} disabled={busy}>
            {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="check" />}
            Activar transcripción automática
          </button>
        </div>
        {error || asr.error ? (
          <p className="form-error" role="alert">
            {error ?? asr.error}
          </p>
        ) : null}
      </div>
    )
  }

  // missing
  const setup = asr.install.setup
  if (setup === 'missing' && !open) {
    return (
      <div className="actions actions--start">
        <button type="button" className="btn btn--ghost" onClick={() => setOpen(true)}>
          <Icon name="download" /> Instalar {ASR_LABEL.charAt(0).toLowerCase() + ASR_LABEL.slice(1)}
        </button>
      </div>
    )
  }
  if (setup === 'ready') {
    // Installed during this visit: the hook activates it on its next check.
    return <p className="hint" role="status">Whisper instalado. Activándolo en el motor…</p>
  }
  return <ModelSetupCard ms={asr.install} copy={ASR_COPY} />
}
