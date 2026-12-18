import { useEffect, useState } from 'react'

// Tiny hash router: "#/estudio?voz=ab12cd34" → { path: "/estudio", params }.
export interface Route {
  path: string
  params: URLSearchParams
}

export const ROUTES = {
  studio: '/estudio',
  voices: '/voces',
  newVoice: '/voces/nueva',
  history: '/historial',
  system: '/sistema',
} as const

function parse(hash: string): Route {
  const raw = hash.replace(/^#/, '') || ROUTES.studio
  const [path, query = ''] = raw.split('?')
  const clean = path.startsWith('/') ? path : `/${path}`
  return { path: clean.replace(/\/+$/, '') || ROUTES.studio, params: new URLSearchParams(query) }
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash))
  useEffect(() => {
    const onChange = () => setRoute(parse(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

export function href(path: string, params?: Record<string, string>): string {
  const q = params ? new URLSearchParams(params).toString() : ''
  return `#${path}${q ? `?${q}` : ''}`
}

export function navigate(path: string, params?: Record<string, string>): void {
  window.location.hash = href(path, params).slice(1)
}
