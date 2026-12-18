import { useCallback, useRef, useState } from 'react'
import { ASR_BACKEND, ASR_REPO, ASR_REPOS, getAsrEngines, listModels, selectAsrBackend } from '../api/engine'
import { errorMessage } from '../api/http'
import { useModelSetup, type ModelSetup } from './useModelSetup'
import { usePoll } from './usePoll'

/**
 * checking – not known yet
 * missing  – no Whisper weights OmniVoice can use are installed
 * inactive – installed, but the engine's active ASR is another backend
 * ready    – reference clips can be transcribed (and empty transcripts work)
 * error    – the engine could not be asked
 */
export type AsrState = 'checking' | 'missing' | 'inactive' | 'ready' | 'error'

export interface Asr {
  state: AsrState
  error: string | null
  /** Install/licence flow for openai/whisper-large-v3-turbo. */
  install: ModelSetup
  activate: () => Promise<void>
  refresh: () => Promise<void>
}

/**
 * Whether the engine can transcribe a voice reference. OmniVoice's own
 * fallback only reuses openai/whisper-large-v3(-turbo), served by the
 * "pytorch-whisper" ASR backend, so "ready" means: one of those installed AND
 * that backend active.
 */
export function useAsr(enabled: boolean): Asr {
  const [state, setState] = useState<AsrState>('checking')
  const [error, setError] = useState<string | null>(null)
  const seq = useRef(0)
  // An install started here is followed by activating the backend.
  const [autoActivate, setAutoActivate] = useState(false)
  const install = useModelSetup(ASR_REPO, enabled && (state === 'missing' || autoActivate))

  const refresh = useCallback(async () => {
    const mine = ++seq.current
    try {
      const [models, engines] = await Promise.all([listModels(), getAsrEngines()])
      if (mine !== seq.current) return
      const installed = models.models.some((m) => (ASR_REPOS as readonly string[]).includes(m.repo_id) && m.installed)
      setError(null)
      setState(!installed ? 'missing' : engines.active === ASR_BACKEND ? 'ready' : 'inactive')
    } catch (err) {
      if (mine !== seq.current) return
      setState('error')
      setError(errorMessage(err))
    }
  }, [])

  const activate = useCallback(async () => {
    await selectAsrBackend()
    setAutoActivate(false)
    await refresh()
  }, [refresh])

  // Slow poll while something is pending; fast while the download runs.
  const delay = install.setup === 'installing' || autoActivate ? 3_000 : 20_000
  usePoll(
    async () => {
      await refresh()
      if (autoActivate && install.setup === 'ready') {
        try {
          await activate()
        } catch (err) {
          setAutoActivate(false)
          setError(errorMessage(err))
        }
      }
    },
    delay,
    enabled && state !== 'ready',
  )

  const startInstall = install.install
  const wrappedInstall: ModelSetup = {
    ...install,
    install: async () => {
      setAutoActivate(true)
      await startInstall()
    },
  }

  return { state: enabled ? state : 'checking', error, install: wrappedInstall, activate, refresh }
}
