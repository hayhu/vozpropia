// Shapes returned by the VoiceStudio engine (see docs/ENGINE_API.md) and by
// the VozPropia server. Only the fields the UI reads are typed; the engine
// sends more.

export interface Health {
  status: 'ok' | 'starting' | string
  device?: string
  engine?: string
  version?: string
  label?: string
}

export interface SystemInfo {
  app_version?: string
  build_commit?: string
  device?: string
  gpu_name?: string
  vram_total_gb?: number
  ram_total_gb?: number
  cpu_model?: string
  cpu_count?: number
  data_dir?: string
  outputs_dir?: string
  model_checkpoint?: string
  ffmpeg_ok?: boolean
  platform?: string
  os_version?: string
  python?: string
}

export interface LiveSysinfo {
  cpu?: number
  ram?: number
  total_ram?: number
  gpu_name?: string
  gpu_utilization?: number | null
  vram?: number
  total_vram?: number
  gpu_active?: boolean
}

export interface ModelStatus {
  status: 'idle' | 'loading' | 'ready' | string
  loaded?: boolean
  loading?: boolean
  checkpoint?: string | null
  sub_stage?: string | null
  detail?: string | null
  progress?: number | null
  error?: string | null
}

export interface LicenceAcceptance {
  repo_id?: string
  license?: string | null
  category?: string
  required: boolean
  accepted: boolean
  state?: 'not_required' | 'accepted' | 'not_accepted' | 'withdrawn' | 'terms_updated' | string
  fingerprint: string
  accepted_at?: string | null
}

export interface LicenceInfo {
  license?: string | null
  credit?: string | null
  notes?: string | null
  commercial_inference?: string | null
  commercial_outputs?: string | null
  source_url?: string | null
  evidence_url?: string | null
}

export interface LicenceDetails {
  repo_id: string
  info: LicenceInfo
  acceptance: LicenceAcceptance
}

export interface ModelEntry {
  repo_id: string
  label?: string
  size_gb?: number
  installed: boolean
  incomplete?: boolean
  size_on_disk_bytes?: number
  license_info?: LicenceInfo | null
  license_acceptance?: LicenceAcceptance | null
}

export interface ModelsResponse {
  models: ModelEntry[]
  disk_free_gb?: number
}

export interface InstallJob {
  repo_id: string
  state: 'downloading' | 'cancelling' | 'failed' | string
  bytes_done?: number
  total_bytes?: number
  rate?: number
  eta_seconds?: number | null
  files_done?: number
  files_total?: number
  error?: string
  retry_after_seconds?: number
}

export interface Profile {
  id: string
  name: string
  ref_text?: string | null
  language?: string | null
  kind?: string | null
  created_at?: number | null
  consent_basis?: string | null
  consent_attested_at?: string | null
  audio_url?: string | null
  is_demo?: number | boolean | null
  description?: string | null
}

export interface HistoryItem {
  id: string
  text: string
  text_truncated?: boolean
  language?: string | null
  profile_id?: string | null
  audio_path?: string | null
  duration_seconds?: number | null
  generation_time?: number | null
  seed?: number | null
  starred?: number | boolean | null
  created_at?: number | null
}

export interface GenerateResult {
  blob: Blob
  audioId: string | null
  duration: number | null
  genTime: number | null
  seed: number | null
}

export type Relationship = 'self' | 'authorized'

export interface ConsentInput {
  profile_id: string
  voice_name: string
  owner_name: string
  relationship: Relationship
  authorization_note: string
  accepted_terms: boolean
}

export interface ConsentRecord extends ConsentInput {
  id: string
  created_at: string
}

export interface ServerInfo {
  version?: string
  engine_reachable: boolean
}
