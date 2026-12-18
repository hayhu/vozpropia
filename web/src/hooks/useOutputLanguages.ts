import { useEffect, useMemo, useState } from 'react'
import { getOutputLanguageNames } from '../api/engine'
import { FALLBACK_LANGUAGE_NAMES, buildLanguageOptions, type LanguageOption } from '../lib/languages'

export interface OutputLanguages {
  options: LanguageOption[]
  /** "engine" when the list came from GET /engines/tts, else the bundled list. */
  source: 'engine' | 'fallback' | 'loading'
}

export function useOutputLanguages(enabled = true): OutputLanguages {
  const [names, setNames] = useState<string[] | null>(null)
  const [source, setSource] = useState<OutputLanguages['source']>('loading')

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    getOutputLanguageNames(controller.signal).then(
      (list) => {
        setNames(list ?? FALLBACK_LANGUAGE_NAMES)
        setSource(list ? 'engine' : 'fallback')
      },
      () => {
        if (controller.signal.aborted) return
        setNames(FALLBACK_LANGUAGE_NAMES)
        setSource('fallback')
      },
    )
    return () => controller.abort()
  }, [enabled])

  const options = useMemo(() => buildLanguageOptions(names ?? FALLBACK_LANGUAGE_NAMES), [names])
  return { options, source }
}
