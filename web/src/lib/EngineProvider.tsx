import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { MODEL_REPO, checkHealth, getModelStatus, getSystemInfo, warmup, type EngineConnection } from '../api/engine'
import type { Health, ModelStatus, SystemInfo } from '../api/types'
import { useModelSetup } from '../hooks/useModelSetup'
import { usePoll } from '../hooks/usePoll'
import { EngineContext, type EngineContextValue } from './engineContext'

const OUTAGE_AFTER = 3

export function EngineProvider({ children }: { children: ReactNode }) {
  const [connection, setConnection] = useState<'checking' | EngineConnection>('checking')
  const [serverDown, setServerDown] = useState(false)
  const [health, setHealth] = useState<Health | null>(null)
  const [system, setSystem] = useState<SystemInfo | null>(null)
  const [modelStatus, setModelStatus] = useState<ModelStatus | null>(null)

  const [wasUp, setWasUp] = useState(false)
  const warmedUp = useRef(false)
  const failures = useRef(0)
  const up = connection === 'up'

  // ── Engine health ──────────────────────────────────────────────────────────
  // One missed poll (a busy engine, a GC pause) is not an outage: an engine
  // that was up is only declared down after OUTAGE_AFTER failures in a row,
  // re-checked quickly meanwhile.
  usePoll(
    async (signal) => {
      const res = await checkHealth(signal)
      if (signal.aborted) return
      if (res.connection === 'up') {
        failures.current = 0
        setConnection('up')
        setWasUp(true)
        setServerDown(false)
        setHealth(res.health)
        return 10_000
      }
      failures.current++
      if (connection === 'up' && failures.current < OUTAGE_AFTER) return 2_000
      setConnection(res.connection)
      setServerDown(res.serverDown)
      setHealth(res.health)
      setModelStatus(null)
      // A restarted engine has an empty model cache: warm it up again.
      warmedUp.current = false
      return 3_000
    },
    3_000,
  )

  // System info: on connect and every minute (device may resolve late).
  usePoll(
    async (signal) => {
      const info = await getSystemInfo(signal)
      if (!signal.aborted) setSystem(info)
    },
    60_000,
    up,
  )

  // ── Model + licence readiness (OmniVoice) ─────────────────────────────────
  const omni = useModelSetup(MODEL_REPO, up)
  const { setup, setupError, model, acceptance, installJob } = omni
  const refreshSetup = omni.refresh
  const startInstall = omni.install
  const acceptModelLicence = omni.accept

  // ── Warm-up + model status ────────────────────────────────────────────────
  const ready = up && setup === 'ready'
  useEffect(() => {
    if (!ready || warmedUp.current) return
    warmedUp.current = true
    warmup().catch(() => {
      warmedUp.current = false
    })
  }, [ready])

  usePoll(
    async (signal) => {
      const status = await getModelStatus(signal)
      if (signal.aborted) return
      setModelStatus(status)
      return status.status === 'loading' ? 2_500 : 15_000
    },
    15_000,
    ready,
  )

  const value = useMemo<EngineContextValue>(
    () => ({
      connection,
      wasUp,
      serverDown,
      health,
      system,
      setup,
      setupError,
      model,
      acceptance,
      installJob,
      modelStatus,
      refreshSetup,
      startInstall,
      acceptModelLicence,
    }),
    [
      connection,
      wasUp,
      serverDown,
      health,
      system,
      setup,
      setupError,
      model,
      acceptance,
      installJob,
      modelStatus,
      refreshSetup,
      startInstall,
      acceptModelLicence,
    ],
  )

  return <EngineContext.Provider value={value}>{children}</EngineContext.Provider>
}
