import { useCallback, useRef, useState } from 'react'
import { acceptLicence, getInstallJob, getLicenceAcceptance, getModel, installModel } from '../api/engine'
import { ApiError, errorMessage } from '../api/http'
import type { InstallJob, LicenceAcceptance, ModelEntry } from '../api/types'
import { usePoll } from './usePoll'

/**
 * unknown    – not checked yet (or disabled, e.g. engine down)
 * missing    – the model is not installed
 * installing – a download is running (or just finished and is being verified)
 * licence    – installed, but its licence is not accepted yet
 * ready      – usable
 * error      – the engine does not list the model, or the check failed
 */
export type SetupState = 'unknown' | 'missing' | 'installing' | 'licence' | 'ready' | 'error'

export interface ModelSetup {
  repoId: string
  setup: SetupState
  setupError: string | null
  model: ModelEntry | null
  acceptance: LicenceAcceptance | null
  installJob: InstallJob | null
  refresh: () => Promise<void>
  install: () => Promise<void>
  accept: () => Promise<void>
}

/** After a download job disappears, /models may still be cached for ~10 s. */
const VERIFY_WINDOW_MS = 30_000

/**
 * Install + licence state of one engine model (`repo_id` as listed by
 * GET /models). Polls fast while downloading, slowly while waiting for the
 * user, and not at all once ready (callers re-check on a 403).
 */
export function useModelSetup(repoId: string, enabled: boolean): ModelSetup {
  const [setup, setSetup] = useState<SetupState>('unknown')
  const [setupError, setSetupError] = useState<string | null>(null)
  const [model, setModel] = useState<ModelEntry | null>(null)
  const [acceptance, setAcceptance] = useState<LicenceAcceptance | null>(null)
  const [installJob, setInstallJob] = useState<InstallJob | null>(null)
  const installingSince = useRef<number | null>(null)
  // Poll, install and 403 handlers can refresh concurrently: only the newest
  // request may write state, so a slow stale answer never wins.
  const seq = useRef(0)

  const refresh = useCallback(async () => {
    const mine = ++seq.current
    const stale = () => mine !== seq.current
    try {
      const [job, entry] = await Promise.all([getInstallJob(repoId), getModel(repoId)])
      if (stale()) return
      setInstallJob(job)
      setModel(entry)
      setSetupError(null)
      if (!entry) {
        setSetup('error')
        setSetupError(`El motor no incluye el modelo ${repoId}.`)
        return
      }
      if (job && (job.state === 'downloading' || job.state === 'cancelling')) {
        installingSince.current ??= Date.now()
        setSetup('installing')
        return
      }
      if (!entry.installed) {
        const since = installingSince.current
        if (since !== null && (!job || job.state !== 'failed') && Date.now() - since < VERIFY_WINDOW_MS) {
          setSetup('installing') // download finished; waiting for the catalogue cache
          return
        }
        installingSince.current = null
        setSetup('missing')
        return
      }
      installingSince.current = null
      const acc = await getLicenceAcceptance(repoId)
      if (stale()) return
      setAcceptance(acc)
      setSetup(acc.required && !acc.accepted ? 'licence' : 'ready')
    } catch (err) {
      if (stale()) return
      setSetup('error')
      setSetupError(errorMessage(err))
    }
  }, [repoId])

  const delay = setup === 'installing' ? 1_500 : installJob?.state === 'failed' ? 2_000 : 15_000
  usePoll(
    async () => {
      await refresh()
    },
    delay,
    enabled && setup !== 'ready',
  )

  const install = useCallback(async () => {
    await installModel(repoId)
    seq.current++
    installingSince.current = Date.now()
    setSetup('installing')
    await refresh()
  }, [repoId, refresh])

  const accept = useCallback(async () => {
    const fingerprint = acceptance?.fingerprint ?? (await getLicenceAcceptance(repoId)).fingerprint
    try {
      const res = await acceptLicence(fingerprint, repoId)
      seq.current++ // discard any refresh that started before the acceptance
      setAcceptance(res)
      setSetup(res.required && !res.accepted ? 'licence' : 'ready')
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // Terms changed since they were shown: show the new ones first.
        setAcceptance(await getLicenceAcceptance(repoId))
        throw new ApiError(409, 'Las condiciones de la licencia se han actualizado. Revísalas y vuelve a aceptarlas.')
      }
      throw err
    }
  }, [acceptance, repoId])

  return {
    repoId,
    // A model that was ready stays ready through an engine blip.
    setup: enabled || setup === 'ready' ? setup : 'unknown',
    setupError,
    model,
    acceptance,
    installJob,
    refresh,
    install,
    accept,
  }
}
