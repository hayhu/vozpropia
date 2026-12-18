import { useEffect, useRef } from 'react'

interface WaveformProps {
  /** min/max pairs. */
  peaks: Float32Array
  /** Fraction (0–1) of the clip kept, the rest is drawn dimmed. */
  keepFrom?: number
  keepTo?: number
  label: string
  height?: number
}

function cssVar(el: Element, name: string, fallback: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim() || fallback
}

export function Waveform({ peaks, keepFrom = 0, keepTo = 1, label, height = 96 }: WaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const draw = () => {
      const dpr = window.devicePixelRatio || 1
      const width = canvas.clientWidth
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, width, height)
      const accent = cssVar(canvas, '--accent', '#f2994a')
      const dim = cssVar(canvas, '--wave-dim', '#4a4642')
      const mid = height / 2
      const buckets = peaks.length / 2
      const bar = 2
      const gap = 1
      const columns = Math.max(1, Math.floor(width / (bar + gap)))
      for (let c = 0; c < columns; c++) {
        const from = Math.floor((c / columns) * buckets)
        const to = Math.max(from + 1, Math.floor(((c + 1) / columns) * buckets))
        let min = 0
        let max = 0
        for (let b = from; b < to; b++) {
          min = Math.min(min, peaks[b * 2])
          max = Math.max(max, peaks[b * 2 + 1])
        }
        const pos = c / columns
        ctx.fillStyle = pos >= keepFrom && pos <= keepTo ? accent : dim
        const top = mid - Math.max(0.5, max * mid * 0.95)
        const h = Math.max(1, (max - min) * mid * 0.95)
        ctx.fillRect(c * (bar + gap), top, bar, h)
      }
      ctx.fillStyle = dim
      ctx.fillRect(0, mid, width, 0.5)
    }
    draw()
    const ro = new ResizeObserver(draw)
    ro.observe(canvas)
    return () => ro.disconnect()
  }, [peaks, keepFrom, keepTo, height])

  return <canvas ref={canvasRef} className="waveform" style={{ height }} role="img" aria-label={label} />
}
