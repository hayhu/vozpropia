import { useCallback, useEffect, useState } from 'react'
import { listConsents } from '../api/consents'
import { listProfiles } from '../api/engine'
import { errorMessage } from '../api/http'
import type { ConsentRecord, Profile } from '../api/types'

export interface ProfilesData {
  profiles: Profile[]
  consents: Map<string, ConsentRecord>
  loading: boolean
  error: string | null
  /** The consent register could not be read: consent badges are unknown. */
  consentsError: string | null
  reload: () => Promise<void>
}

type ConsentsResult = { ok: true; records: ConsentRecord[] } | { ok: false; error: string }

function fetchAll(): Promise<[Profile[], ConsentsResult]> {
  return Promise.all([
    listProfiles(),
    listConsents().then(
      (records): ConsentsResult => ({ ok: true, records }),
      (err: unknown): ConsentsResult => ({ ok: false, error: errorMessage(err) }),
    ),
  ])
}

/** Voice profiles from the engine joined with VozPropia's consent register. */
export function useProfiles(enabled = true): ProfilesData {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [consents, setConsents] = useState<Map<string, ConsentRecord>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [consentsError, setConsentsError] = useState<string | null>(null)

  const apply = useCallback((p: Profile[], c: ConsentsResult) => {
    setProfiles(p)
    // Records of deleted voices stay in the register as an audit trail; the
    // map is only ever read by the ids of existing profiles.
    if (c.ok) setConsents(new Map(c.records.map((r) => [r.profile_id, r])))
    setConsentsError(c.ok ? null : c.error)
    setError(null)
    setLoading(false)
  }, [])
  const fail = useCallback((err: unknown) => {
    setError(errorMessage(err))
    setLoading(false)
  }, [])

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const [p, c] = await fetchAll()
      apply(p, c)
    } catch (err) {
      fail(err)
    }
  }, [apply, fail])

  useEffect(() => {
    if (!enabled) return
    let alive = true
    fetchAll().then(
      ([p, c]) => alive && apply(p, c),
      (err: unknown) => alive && fail(err),
    )
    return () => {
      alive = false
    }
  }, [enabled, apply, fail])

  return { profiles, consents, loading, error, consentsError, reload }
}

export function isDemo(p: Profile): boolean {
  return p.is_demo === true || p.is_demo === 1
}
