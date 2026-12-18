import { useEffect, useRef } from 'react'

/**
 * Runs `fn` now and then every `intervalMs` (or whatever `fn` returns as the
 * next delay) while `enabled`. Calls never overlap.
 */
export function usePoll(
  fn: (signal: AbortSignal) => Promise<number | void> | number | void,
  intervalMs: number,
  enabled = true,
): void {
  const fnRef = useRef(fn)
  useEffect(() => {
    fnRef.current = fn
  })

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let timer: number | undefined
    const tick = async () => {
      let next: number | void = intervalMs
      try {
        next = await fnRef.current(controller.signal)
      } catch {
        // Callers handle their own errors; keep polling regardless.
      }
      if (!controller.signal.aborted) {
        timer = window.setTimeout(tick, typeof next === 'number' ? next : intervalMs)
      }
    }
    void tick()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [intervalMs, enabled])
}
