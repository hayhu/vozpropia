import { createContext, useContext } from 'react'
import type { EngineConnection } from '../api/engine'
import type { Health, InstallJob, LicenceAcceptance, ModelEntry, ModelStatus, SystemInfo } from '../api/types'
import type { SetupState } from '../hooks/useModelSetup'

export type { SetupState } from '../hooks/useModelSetup'

export interface EngineContextValue {
  connection: 'checking' | EngineConnection
  /** The engine was reachable at some point in this session. */
  wasUp: boolean
  serverDown: boolean
  health: Health | null
  system: SystemInfo | null
  setup: SetupState
  setupError: string | null
  model: ModelEntry | null
  acceptance: LicenceAcceptance | null
  installJob: InstallJob | null
  modelStatus: ModelStatus | null
  refreshSetup: () => Promise<void>
  startInstall: () => Promise<void>
  acceptModelLicence: () => Promise<void>
}

export const EngineContext = createContext<EngineContextValue | null>(null)

export function useEngine(): EngineContextValue {
  const ctx = useContext(EngineContext)
  if (!ctx) throw new Error('useEngine must be used inside <EngineProvider>')
  return ctx
}

/** "GPU NVIDIA GeForce GTX 1060" / "CPU" for the status pill. */
export function deviceLabel(system: SystemInfo | null, health: Health | null): string | null {
  const device = (system?.device || health?.device || '').toLowerCase()
  if (!device || device === 'unknown') return null
  if (device.startsWith('cuda') || device === 'gpu') {
    return system?.gpu_name ? `GPU ${system.gpu_name}` : 'GPU'
  }
  if (device === 'mps') return 'GPU Apple'
  return 'CPU'
}
