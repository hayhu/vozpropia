import { useEffect, useState } from 'react'

/** Seconds elapsed since `since` (ms epoch), ticking while it is set. */
export function useElapsed(since: number | null, tickMs = 250): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (since === null) return
    const id = window.setInterval(() => setNow(Date.now()), tickMs)
    return () => window.clearInterval(id)
  }, [since, tickMs])
  return since === null ? 0 : Math.max(0, (now - since) / 1000)
}
