// Browser-side audio tooling for the reference sample: decode, analyse,
// trim silence and encode as 16-bit PCM mono WAV at the file's own sample
// rate (the engine resamples with a proper filter; doing it here with an
// OfflineAudioContext would alias).

/** The engine keeps a whole-clip transcript only up to this length. */
export const DEFAULT_MAX_REF_SECONDS = 20
/** Longer clips are cut to this much speech (the engine's own window). */
export const REF_WINDOW_SECONDS = 15
const FALLBACK_SAMPLE_RATE = 48_000
const FRAME_SECONDS = 0.02
const TRIM_PAD_SECONDS = 0.15
const CLIP_LEVEL = 0.99

export type Level = 'ok' | 'warn' | 'bad'

export interface Criterion {
  id: 'duration' | 'level' | 'clipping' | 'silence'
  label: string
  level: Level
  value: string
  advice: string
}

export interface SampleAnalysis {
  /** Duration of the original file. */
  totalSeconds: number
  /** Duration after trimming leading/trailing silence. */
  speechSeconds: number
  trimStart: number
  trimEnd: number
  rmsDb: number
  peak: number
  clipRatio: number
  silenceRatio: number
  voiced: boolean
  criteria: Criterion[]
  blocking: boolean
}

export interface ProcessedSample {
  analysis: SampleAnalysis
  /** min/max pairs for the waveform, PEAK_BUCKETS long. */
  peaks: Float32Array
  /** Mono samples at the original rate. */
  mono: Float32Array
  sampleRate: number
}

export const PEAK_BUCKETS = 720

const num = (v: number, d = 1) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: d }).format(v)

const validRate = (r: number) => (Number.isFinite(r) && r >= 8_000 && r <= 192_000 ? r : null)

function findAscii(bytes: Uint8Array, text: string, from = 0, limit = bytes.length): number {
  const end = Math.min(bytes.length - text.length, limit)
  outer: for (let i = from; i <= end; i++) {
    for (let j = 0; j < text.length; j++) if (bytes[i + j] !== text.charCodeAt(j)) continue outer
    return i
  }
  return -1
}

const MP3_RATES = [
  [11_025, 12_000, 8_000], // MPEG 2.5
  null,
  [22_050, 24_000, 16_000], // MPEG 2
  [44_100, 48_000, 32_000], // MPEG 1
]

/**
 * The sample rate stored in the file header, so the browser decodes without
 * resampling. Covers WAV, FLAC, MP3, Ogg (Vorbis/Opus), MP4/M4A; WebM is
 * Opus from MediaRecorder (48 kHz). Unknown → 48 kHz.
 */
export function sniffSampleRate(data: ArrayBuffer): number {
  const b = new Uint8Array(data)
  const v = new DataView(data)
  try {
    if (findAscii(b, 'RIFF', 0, 0) === 0 && findAscii(b, 'WAVE', 8, 8) === 8) {
      const fmt = findAscii(b, 'fmt ', 12, 4096)
      if (fmt >= 0) return validRate(v.getUint32(fmt + 12, true)) ?? FALLBACK_SAMPLE_RATE
    }
    if (findAscii(b, 'fLaC', 0, 0) === 0) {
      // STREAMINFO starts at byte 8; the rate is its first 20 bits after 10 bytes.
      const rate = (b[18] << 12) | (b[19] << 4) | (b[20] >> 4)
      return validRate(rate) ?? FALLBACK_SAMPLE_RATE
    }
    if (findAscii(b, 'OggS', 0, 0) === 0) {
      if (findAscii(b, 'OpusHead', 0, 512) >= 0) return 48_000
      const vorbis = findAscii(b, 'vorbis', 0, 512)
      if (vorbis >= 0) return validRate(v.getUint32(vorbis + 6 + 5, true)) ?? FALLBACK_SAMPLE_RATE
    }
    if (findAscii(b, 'ftyp', 4, 4) === 4) {
      const entry = findAscii(b, 'mp4a', 0, Math.min(b.length, 8 * 1024 * 1024))
      if (entry >= 0) return validRate(v.getUint16(entry + 28)) ?? FALLBACK_SAMPLE_RATE
    }
    // MP3: skip an ID3v2 tag, then read the first frame header.
    let pos = 0
    if (findAscii(b, 'ID3', 0, 0) === 0) {
      pos = 10 + ((b[6] & 0x7f) << 21) + ((b[7] & 0x7f) << 14) + ((b[8] & 0x7f) << 7) + (b[9] & 0x7f)
    }
    for (let i = pos; i < Math.min(b.length - 3, pos + 64 * 1024); i++) {
      if (b[i] === 0xff && (b[i + 1] & 0xe0) === 0xe0) {
        const version = (b[i + 1] >> 3) & 0x03
        const layer = (b[i + 1] >> 1) & 0x03
        const index = (b[i + 2] >> 2) & 0x03
        const table = MP3_RATES[version]
        if (table && layer !== 0 && index !== 3) return table[index]
      }
    }
  } catch {
    // Truncated header: fall through.
  }
  return FALLBACK_SAMPLE_RATE
}

export async function decodeAudio(blob: Blob): Promise<AudioBuffer> {
  const data = await blob.arrayBuffer()
  // An OfflineAudioContext decodes without needing a user gesture; created at
  // the file's own rate, decodeAudioData does not resample.
  const ctx = new OfflineAudioContext(1, 1, sniffSampleRate(data))
  try {
    return await ctx.decodeAudioData(data)
  } catch {
    throw new Error(
      'No se ha podido leer el audio. Prueba con otro formato (WAV o MP3) o vuelve a grabar la muestra.',
    )
  }
}

export function toMono(buffer: AudioBuffer): Float32Array {
  const { numberOfChannels: ch, length } = buffer
  if (ch === 1) return buffer.getChannelData(0).slice()
  const out = new Float32Array(length)
  for (let c = 0; c < ch; c++) {
    const data = buffer.getChannelData(c)
    for (let i = 0; i < length; i++) out[i] += data[i] / ch
  }
  return out
}

function toDb(value: number): number {
  return value > 0 ? 20 * Math.log10(value) : -120
}

function computePeaks(mono: Float32Array): Float32Array {
  const peaks = new Float32Array(PEAK_BUCKETS * 2)
  const size = mono.length / PEAK_BUCKETS
  for (let b = 0; b < PEAK_BUCKETS; b++) {
    const start = Math.floor(b * size)
    const end = Math.max(start + 1, Math.floor((b + 1) * size))
    let min = 0
    let max = 0
    for (let i = start; i < end && i < mono.length; i++) {
      const v = mono[i]
      if (v < min) min = v
      if (v > max) max = v
    }
    peaks[b * 2] = min
    peaks[b * 2 + 1] = max
  }
  return peaks
}

export function analyse(
  mono: Float32Array,
  sampleRate: number,
  maxRefSeconds = DEFAULT_MAX_REF_SECONDS,
): SampleAnalysis {
  const totalSeconds = mono.length / sampleRate
  const frame = Math.max(1, Math.round(sampleRate * FRAME_SECONDS))
  const frames = Math.max(1, Math.ceil(mono.length / frame))
  const frameDb = new Float32Array(frames)
  let peak = 0
  let clipped = 0
  for (let f = 0; f < frames; f++) {
    let sum = 0
    const start = f * frame
    const end = Math.min(mono.length, start + frame)
    for (let i = start; i < end; i++) {
      const v = mono[i]
      const a = Math.abs(v)
      if (a > peak) peak = a
      if (a >= CLIP_LEVEL) clipped++
      sum += v * v
    }
    frameDb[f] = toDb(Math.sqrt(sum / Math.max(1, end - start)))
  }

  // Adaptive silence threshold: 35 dB under the loud part of the take, kept
  // within sane absolute bounds so a whisper-quiet file is still judged.
  const sorted = Array.from(frameDb).sort((a, b) => a - b)
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]
  const threshold = Math.min(-35, Math.max(-60, p95 - 35))

  let first = -1
  let last = -1
  let active = 0
  let activeEnergy = 0
  for (let f = 0; f < frames; f++) {
    if (frameDb[f] > threshold) {
      if (first < 0) first = f
      last = f
      active++
      activeEnergy += 10 ** (frameDb[f] / 10)
    }
  }
  const voiced = active * FRAME_SECONDS >= 0.5
  const silenceRatio = 1 - active / frames
  const rmsDb = active ? 10 * Math.log10(activeEnergy / active) : -120
  const clipRatio = clipped / Math.max(1, mono.length)

  const trimStart = first < 0 ? 0 : Math.max(0, first * FRAME_SECONDS - TRIM_PAD_SECONDS)
  const trimEnd = last < 0 ? totalSeconds : Math.min(totalSeconds, (last + 1) * FRAME_SECONDS + TRIM_PAD_SECONDS)
  const speechSeconds = Math.max(0, trimEnd - trimStart)

  const criteria: Criterion[] = []

  // Duration
  {
    const d = speechSeconds
    const value = `${num(d)} s`
    let level: Level = 'ok'
    let advice = 'Duración ideal: entre 6 y 15 segundos de voz.'
    const max = num(maxRefSeconds, 0)
    if (!voiced) {
      level = 'bad'
      advice = 'No se detecta voz en la muestra. Comprueba el micrófono y vuelve a grabar.'
    } else if (d < 3) {
      level = 'bad'
      advice = 'Demasiado corta: con menos de 3 s el clon no se parece. Graba al menos 6 segundos.'
    } else if (d < 6) {
      level = 'warn'
      advice = 'Algo corta. Funcionará, pero con 6–15 s de voz el parecido mejora mucho.'
    } else if (d > maxRefSeconds) {
      level = 'warn'
      advice = `Larga: con más de ${max} s el motor no puede usar la transcripción. Se recortará a ${REF_WINDOW_SECONDS} s.`
    } else if (d > REF_WINDOW_SECONDS) {
      level = 'warn'
      advice = `Algo larga. Funciona hasta ${max} s, pero 6–15 s es lo ideal y cada generación será más rápida.`
    }
    criteria.push({ id: 'duration', label: 'Duración', level, value, advice })
  }

  // Level (RMS of the voiced part)
  {
    let level: Level = 'ok'
    let advice = 'Nivel de voz correcto.'
    if (!voiced) {
      level = 'bad'
      advice = 'No hay voz suficiente para medir el nivel.'
    } else if (rmsDb < -35) {
      level = 'warn'
      advice = 'Nivel muy bajo: acércate al micrófono (un palmo) o sube su ganancia en el sistema.'
    } else if (rmsDb < -28) {
      level = 'ok'
      advice = 'Nivel algo bajo pero aceptable.'
    }
    criteria.push({
      id: 'level',
      label: 'Nivel medio',
      level,
      value: voiced ? `${num(rmsDb)} dBFS` : '—',
      advice,
    })
  }

  // Clipping
  {
    let level: Level = 'ok'
    let advice = 'Sin saturación.'
    if (clipRatio > 0.01) {
      // A warning, never a blocker: the clone still works, only less cleanly.
      level = 'warn'
      advice = 'Saturación fuerte: la voz se distorsiona y el clon lo copiará. Aléjate del micrófono o baja la ganancia y repite.'
    } else if (clipRatio > 0.001) {
      level = 'warn'
      advice = 'Algo de saturación en los picos. Si puedes, baja un poco la ganancia y repite.'
    } else if (peak >= CLIP_LEVEL) {
      advice = 'Algún pico toca el máximo, pero es inapreciable.'
    }
    criteria.push({
      id: 'clipping',
      label: 'Saturación',
      level,
      value: `pico ${num(toDb(peak))} dBFS · ${num(clipRatio * 100, 2)} %`,
      advice,
    })
  }

  // Silence
  {
    const pct = silenceRatio * 100
    let level: Level = 'ok'
    let advice = 'Buena proporción de voz.'
    if (pct > 50) {
      level = 'warn'
      advice = 'Más de la mitad es silencio. Habla de forma continua; los silencios iniciales y finales se recortan solos.'
    } else if (pct > 30) {
      advice = 'Hay pausas, pero es aceptable. Los silencios de los extremos se recortarán.'
    }
    criteria.push({ id: 'silence', label: 'Silencio', level, value: `${num(pct, 0)} %`, advice })
  }

  return {
    totalSeconds,
    speechSeconds,
    trimStart,
    trimEnd,
    rmsDb,
    peak,
    clipRatio,
    silenceRatio,
    voiced,
    criteria,
    blocking: criteria.some((c) => c.level === 'bad'),
  }
}

export async function processSample(blob: Blob, maxRefSeconds = DEFAULT_MAX_REF_SECONDS): Promise<ProcessedSample> {
  const buffer = await decodeAudio(blob)
  const mono = toMono(buffer)
  return {
    analysis: analyse(mono, buffer.sampleRate, maxRefSeconds),
    peaks: computePeaks(mono),
    mono,
    sampleRate: buffer.sampleRate,
  }
}

export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const bytesPerSample = 2
  const dataSize = samples.length * bytesPerSample
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i))
  }
  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true) // PCM chunk size
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * bytesPerSample, true)
  view.setUint16(32, bytesPerSample, true)
  view.setUint16(34, 16, true)
  writeStr(36, 'data')
  view.setUint32(40, dataSize, true)
  let offset = 44
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
    offset += 2
  }
  return new Blob([buffer], { type: 'audio/wav' })
}

export interface ExportOptions {
  trimSilence: boolean
  /** Keep at most this many seconds of speech (null = everything). */
  maxSeconds: number | null
}

/** Mono 16-bit PCM WAV at the decoded (native) rate, optionally trimmed. */
export async function exportWav(sample: ProcessedSample, opts: ExportOptions): Promise<{ wav: Blob; seconds: number }> {
  const { analysis, mono, sampleRate } = sample
  let start = 0
  let end = mono.length
  if (opts.trimSilence) {
    start = Math.floor(analysis.trimStart * sampleRate)
    end = Math.ceil(analysis.trimEnd * sampleRate)
  }
  if (opts.maxSeconds !== null) end = Math.min(end, start + Math.floor(opts.maxSeconds * sampleRate))
  const out = mono.slice(start, Math.max(start + 1, end))
  // Short fades avoid clicks at cut points.
  const fade = Math.min(out.length >> 1, Math.round(sampleRate * 0.01))
  for (let i = 0; i < fade; i++) {
    const g = i / fade
    out[i] *= g
    out[out.length - 1 - i] *= g
  }
  return { wav: encodeWav(out, sampleRate), seconds: out.length / sampleRate }
}

/** Accepted upload types (by extension, MIME is unreliable on Windows). */
export const ACCEPTED_EXTENSIONS = ['wav', 'mp3', 'm4a', 'ogg', 'webm', 'flac'] as const
export const ACCEPT_ATTR = ACCEPTED_EXTENSIONS.map((e) => `.${e}`).join(',') + ',audio/*'
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024
export const MAX_UPLOAD_SECONDS = 5 * 60

export function validateUpload(file: File): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (!(ACCEPTED_EXTENSIONS as readonly string[]).includes(ext) && !file.type.startsWith('audio/')) {
    return `Formato no admitido (.${ext || '?'}). Usa WAV, MP3, M4A, OGG, WEBM o FLAC.`
  }
  if (file.size > MAX_UPLOAD_BYTES) return 'El archivo supera los 25 MB. Usa un fragmento más corto (basta con 15 segundos).'
  if (file.size === 0) return 'El archivo está vacío.'
  return null
}

/**
 * Duration from the file's metadata via an <audio> element, without decoding
 * the whole file into memory. Null when the browser cannot tell.
 */
export function probeDuration(file: Blob, timeoutMs = 8_000): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const audio = document.createElement('audio')
    audio.preload = 'metadata'
    const finish = (value: number | null) => {
      window.clearTimeout(timer)
      audio.removeAttribute('src')
      audio.load()
      URL.revokeObjectURL(url)
      resolve(value)
    }
    const timer = window.setTimeout(() => finish(null), timeoutMs)
    audio.onloadedmetadata = () => finish(Number.isFinite(audio.duration) ? audio.duration : null)
    audio.onerror = () => finish(null)
    audio.src = url
  })
}

/** Size, type and (when knowable) duration checks before decoding. */
export async function checkUpload(file: File): Promise<string | null> {
  const basic = validateUpload(file)
  if (basic) return basic
  const seconds = await probeDuration(file)
  if (seconds !== null && seconds > MAX_UPLOAD_SECONDS) {
    return `El audio dura más de ${MAX_UPLOAD_SECONDS / 60} minutos. Recorta un fragmento de 10–15 segundos de voz y súbelo.`
  }
  return null
}
