const dateFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})
const num1 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1, minimumFractionDigits: 1 })
const num0 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 })

/** Engine timestamps are epoch seconds (REAL). */
export function fromEpoch(value: number | null | undefined): Date | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null
  return new Date(value < 1e12 ? value * 1000 : value)
}

export function formatDate(value: number | string | null | undefined): string {
  const d = typeof value === 'string' ? new Date(value) : fromEpoch(value)
  return d && !Number.isNaN(d.getTime()) ? dateFmt.format(d) : '—'
}

export function formatDateTime(value: number | null | undefined): string {
  const d = fromEpoch(value)
  return d ? dateTimeFmt.format(d) : '—'
}

/** 14.23 → "14,2 s"; 75 → "1:15 min". */
export function formatSeconds(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  if (value < 60) return `${num1.format(value)} s`
  const m = Math.floor(value / 60)
  const s = Math.round(value % 60)
  return `${m}:${String(s).padStart(2, '0')} min`
}

/** Stopwatch style: 0:07. */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '0 MB'
  const gb = bytes / 1024 ** 3
  if (gb >= 1) return `${num1.format(gb)} GB`
  return `${num0.format(bytes / 1024 ** 2)} MB`
}

export function formatGb(value: number | null | undefined): string {
  return value === null || value === undefined || !Number.isFinite(value) ? '—' : `${num1.format(value)} GB`
}

export function formatNumber(value: number, digits = 1): string {
  return new Intl.NumberFormat('es-ES', { maximumFractionDigits: digits }).format(value)
}

/** "Mi voz: Ana" → "mi-voz-ana" (for download file names). */
export function slugify(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'voz'
  )
}

export function stamp(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}`
}

export function downloadName(voiceName: string, date = new Date()): string {
  return `vozpropia-${slugify(voiceName)}-${stamp(date)}.wav`
}
