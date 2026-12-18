// Typed client for the VoiceStudio engine, always through the same-origin
// `/engine/*` proxy of the VozPropia server.
import { ApiError, getJson, postForm, request, sendJson } from './http'
import type {
  GenerateResult,
  Health,
  HistoryItem,
  InstallJob,
  LicenceAcceptance,
  LicenceDetails,
  LiveSysinfo,
  ModelStatus,
  ModelsResponse,
  Profile,
  SystemInfo,
} from './types'

export const ENGINE = '/engine'

/** The cloning model VozPropia relies on. */
export const MODEL_REPO = 'k2-fsa/OmniVoice'
export const MODEL_SIZE_GB = 2.4

export type EngineConnection = 'down' | 'starting' | 'up'

export interface HealthCheck {
  connection: EngineConnection
  health: Health | null
  /** True when even the VozPropia server did not answer. */
  serverDown: boolean
}

export async function checkHealth(signal?: AbortSignal): Promise<HealthCheck> {
  let res: Response
  try {
    res = await fetch(`${ENGINE}/health`, { signal, headers: { Accept: 'application/json' } })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    return { connection: 'down', health: null, serverDown: true }
  }
  let body: unknown = null
  try {
    body = await res.json()
  } catch {
    body = null
  }
  const health = body && typeof body === 'object' && 'status' in body ? (body as Health) : null
  if (res.ok) return { connection: 'up', health, serverDown: false }
  // The engine answers 503 {status:"starting"} while booting; the VozPropia
  // proxy answers 503 {detail:"…"} when nothing listens on the engine port.
  if (res.status === 503 && health?.status === 'starting') {
    return { connection: 'starting', health, serverDown: false }
  }
  return { connection: 'down', health: null, serverDown: false }
}

export const getSystemInfo = (signal?: AbortSignal) => getJson<SystemInfo>(`${ENGINE}/system/info`, signal)
export const getLiveSysinfo = (signal?: AbortSignal) => getJson<LiveSysinfo>(`${ENGINE}/sysinfo`, signal)
export const getModelStatus = (signal?: AbortSignal) => getJson<ModelStatus>(`${ENGINE}/model/status`, signal)
export const warmup = () => sendJson<unknown>('POST', `${ENGINE}/setup/warmup`)

// ── Models & licence ─────────────────────────────────────────────────────────

export async function getModel(repoId = MODEL_REPO): Promise<ModelEntry | null> {
  const res = await getJson<ModelsResponse>(`${ENGINE}/models`)
  return res.models.find((m) => m.repo_id === repoId) ?? null
}
type ModelEntry = ModelsResponse['models'][number]

export const installModel = (repoId = MODEL_REPO) =>
  sendJson<{ status: string }>('POST', `${ENGINE}/models/install`, { repo_id: repoId })

export async function getInstallJob(repoId = MODEL_REPO): Promise<InstallJob | null> {
  const res = await getJson<{ jobs: InstallJob[] }>(`${ENGINE}/models/install/status`)
  return res.jobs.find((j) => j.repo_id === repoId) ?? null
}

// The licence routes declare `{repo_id:path}`, so the slash in the repo id is
// sent literally (an encoded %2F would be decoded by the proxy anyway).
export const getLicenceAcceptance = (repoId = MODEL_REPO) =>
  getJson<LicenceAcceptance>(`${ENGINE}/models/licenses/acceptance/${repoId}`)

export const getLicenceDetails = (repoId = MODEL_REPO) =>
  getJson<LicenceDetails>(`${ENGINE}/models/licenses/details/${repoId}`)

export const acceptLicence = (fingerprint: string, repoId = MODEL_REPO) =>
  sendJson<LicenceAcceptance>('POST', `${ENGINE}/models/licenses/accept`, {
    repo_id: repoId,
    fingerprint,
    accepted: true,
  })

// ── Profiles ────────────────────────────────────────────────────────────────

export const listProfiles = (signal?: AbortSignal) => getJson<Profile[]>(`${ENGINE}/profiles`, signal)

export async function getProfile(id: string): Promise<Profile | null> {
  try {
    return await getJson<Profile>(`${ENGINE}/profiles/${encodeURIComponent(id)}`)
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

export interface CreateProfileInput {
  name: string
  audio: Blob
  refText: string
  language: string
}

export function createProfile(input: CreateProfileInput): Promise<Profile> {
  const form = new FormData()
  form.append('name', input.name)
  form.append('ref_audio', new File([input.audio], 'referencia.wav', { type: 'audio/wav' }))
  form.append('ref_text', input.refText)
  form.append('language', input.language)
  return postForm<Profile>(`${ENGINE}/profiles`, form)
}

/** Partial update: only the given fields change. */
export const updateProfile = (id: string, patch: { name?: string; ref_text?: string }) =>
  sendJson<Profile>('PUT', `${ENGINE}/profiles/${encodeURIComponent(id)}`, patch)

export const deleteProfile = (id: string) =>
  sendJson<null>('DELETE', `${ENGINE}/profiles/${encodeURIComponent(id)}`)

export const attestProfile = (id: string, basis: 'own_voice' | 'speaker_permission') =>
  sendJson<unknown>('POST', `${ENGINE}/profiles/${encodeURIComponent(id)}/attestation`, { basis })

/** Playable URL of a profile's reference clip. */
export function profileAudioUrl(p: Profile): string {
  return p.audio_url ? `${ENGINE}${p.audio_url}` : `${ENGINE}/profiles/${encodeURIComponent(p.id)}/audio`
}

// ── Generation & history ─────────────────────────────────────────────────────

export interface GenerateInput {
  text: string
  profileId: string
  language: string
  speed: number
  seed: number | null
}

function numberHeader(res: Response, name: string): number | null {
  const v = res.headers.get(name)
  if (v === null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export async function generate(input: GenerateInput, signal?: AbortSignal): Promise<GenerateResult> {
  const form = new FormData()
  form.append('text', input.text)
  form.append('profile_id', input.profileId)
  form.append('language', input.language)
  form.append('speed', String(input.speed))
  if (input.seed !== null) form.append('seed', String(input.seed))
  const res = await request(`${ENGINE}/generate`, { method: 'POST', body: form, signal })
  const blob = await res.blob()
  return {
    blob,
    audioId: res.headers.get('X-Audio-Id'),
    duration: numberHeader(res, 'X-Audio-Duration'),
    genTime: numberHeader(res, 'X-Gen-Time'),
    seed: numberHeader(res, 'X-Seed'),
  }
}

export const listHistory = (signal?: AbortSignal) =>
  getJson<HistoryItem[]>(`${ENGINE}/history?text_limit=400`, signal)

export const deleteHistory = (id: string) =>
  sendJson<unknown>('DELETE', `${ENGINE}/history/${encodeURIComponent(id)}`)

export const setHistoryStarred = (id: string, starred: boolean) =>
  sendJson<unknown>('PUT', `${ENGINE}/history/${encodeURIComponent(id)}/starred`, { starred })

export const historyAudioUrl = (id: string) => `${ENGINE}/audio/${encodeURIComponent(id)}.wav`

// ── Languages ───────────────────────────────────────────────────────────────

interface TtsEngines {
  active: string
  backends: { id: string; supported_language_names?: string[] | null; max_ref_seconds?: number | null }[]
}

/**
 * Language names the active TTS backend accepts, or null when the engine
 * leaves the set open (or the endpoint is unavailable).
 */
export async function getOutputLanguageNames(signal?: AbortSignal): Promise<string[] | null> {
  const res = await getJson<TtsEngines>(`${ENGINE}/engines/tts`, signal)
  const active = res.backends.find((b) => b.id === res.active)
  const names = active?.supported_language_names
  return Array.isArray(names) && names.length ? names : null
}

/** Reference clips longer than this lose their transcript in the engine. */
export const DEFAULT_MAX_REF_SECONDS = 20

export async function getMaxRefSeconds(signal?: AbortSignal): Promise<number> {
  try {
    const res = await getJson<TtsEngines>(`${ENGINE}/engines/tts`, signal)
    const value = res.backends.find((b) => b.id === res.active)?.max_ref_seconds
    return typeof value === 'number' && value > 0 ? value : DEFAULT_MAX_REF_SECONDS
  } catch {
    return DEFAULT_MAX_REF_SECONDS
  }
}

// ── Speech recognition (reference transcripts) ──────────────────────────────

/**
 * OmniVoice's own transcription fallback only reuses these Whisper weights,
 * loaded through the engine's "pytorch-whisper" ASR backend.
 */
export const ASR_REPO = 'openai/whisper-large-v3-turbo'
export const ASR_REPOS = [ASR_REPO, 'openai/whisper-large-v3'] as const
export const ASR_BACKEND = 'pytorch-whisper'
export const ASR_SIZE_GB = 1.6

export const listModels = (signal?: AbortSignal) => getJson<ModelsResponse>(`${ENGINE}/models`, signal)

export interface AsrEngines {
  active: string
  backends: { id: string; available: boolean; routing_status?: string; reason?: string | null }[]
}

export const getAsrEngines = (signal?: AbortSignal) => getJson<AsrEngines>(`${ENGINE}/engines/asr`, signal)

/**
 * Makes "pytorch-whisper" the active ASR engine. No model_id: the engine only
 * accepts one for faster-whisper (400 otherwise); pytorch-whisper loads
 * openai/whisper-large-v3-turbo by default.
 */
export const selectAsrBackend = () =>
  sendJson<{ family: string; active: string }>('POST', `${ENGINE}/engines/select`, {
    family: 'asr',
    backend_id: ASR_BACKEND,
  })

/** Transcribes a reference clip with the active ASR engine (409 = no model). */
export async function transcribeReference(wav: Blob, languageIso: string | null, signal?: AbortSignal): Promise<string> {
  const form = new FormData()
  form.append('audio', new File([wav], 'referencia.wav', { type: 'audio/wav' }))
  if (languageIso) form.append('language', languageIso)
  form.append('mode', 'reference')
  const res = await postForm<{ text?: string }>(`${ENGINE}/transcribe`, form, signal)
  return (res.text ?? '').trim()
}

// ── Local translation (NLLB) ────────────────────────────────────────────────

export interface TranslateRow {
  id: string
  text: string
  error?: string
}

/**
 * Translates segments with the engine's local NLLB-200 model. The provider
 * is always "nllb": the engine's default ("google") is an online service
 * VozPropia must never use.
 */
export async function translateLocal(
  segments: { id: string; text: string }[],
  targetLang: string,
  sourceLang: string,
  signal?: AbortSignal,
): Promise<TranslateRow[]> {
  const res = await request(`${ENGINE}/dub/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      segments,
      target_lang: targetLang,
      source_lang: sourceLang,
      provider: 'nllb',
      quality: 'fast',
    }),
    signal,
  })
  const body = (await res.json()) as { translated?: TranslateRow[] }
  return body.translated ?? []
}
