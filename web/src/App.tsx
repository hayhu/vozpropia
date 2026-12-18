import { useEffect, useRef } from 'react'
import { Header } from './components/Header'
import { HistoryPage } from './features/history/HistoryPage'
import { EngineDownScreen, EngineLostBanner } from './features/setup/SetupPanel'
import { StudioPage } from './features/studio/StudioPage'
import { SystemPage } from './features/system/SystemPage'
import { VoicesPage } from './features/voices/VoicesPage'
import { NewVoiceWizard } from './features/wizard/NewVoiceWizard'
import { EngineProvider } from './lib/EngineProvider'
import { useEngine } from './lib/engineContext'
import { ROUTES, useRoute, type Route } from './lib/router'

const TITLES: Record<string, string> = {
  [ROUTES.studio]: 'Estudio',
  [ROUTES.voices]: 'Mis voces',
  [ROUTES.newVoice]: 'Nueva voz',
  [ROUTES.history]: 'Historial',
  [ROUTES.system]: 'Sistema',
}

function Page({ route }: { route: Route }) {
  const { connection, wasUp } = useEngine()
  if (route.path === ROUTES.system) return <SystemPage />
  // Before the engine was ever reached there is nothing to lose: show the
  // full-page screen. After that, keep the page (and the user's work)
  // mounted and show a banner while the engine comes back.
  if (connection !== 'up' && !wasUp) return <EngineDownScreen />
  return (
    <>
      {connection !== 'up' ? <EngineLostBanner /> : null}
      <RoutePage route={route} />
    </>
  )
}

function RoutePage({ route }: { route: Route }) {
  switch (route.path) {
    case ROUTES.voices:
      return <VoicesPage highlightId={route.params.get('voz')} />
    case ROUTES.newVoice:
      return <NewVoiceWizard />
    case ROUTES.history:
      return <HistoryPage />
    default:
      return <StudioPage voiceParam={route.params.get('voz')} />
  }
}

function Shell() {
  const route = useRoute()
  const mainRef = useRef<HTMLElement>(null)
  const first = useRef(true)

  // On navigation: update the title and move focus to the new page heading.
  useEffect(() => {
    document.title = `${TITLES[route.path] ?? 'Estudio'} · VozPropia`
    if (first.current) {
      first.current = false
      return
    }
    const heading = mainRef.current?.querySelector<HTMLElement>('h1')
    heading?.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  }, [route.path])

  return (
    <>
      <a className="skip-link" href="#contenido" onClick={(e) => {
        e.preventDefault()
        mainRef.current?.focus()
      }}>
        Saltar al contenido
      </a>
      <Header currentPath={route.path} />
      <main id="contenido" ref={mainRef} tabIndex={-1} className="main">
        <Page route={route} />
      </main>
      <footer className="footer">
        <p>
          VozPropia · clonación de voz local con el motor{' '}
          <a href="https://github.com/debpalash/VoiceStudio" target="_blank" rel="noopener noreferrer">
            VoiceStudio
          </a>{' '}
          (AGPL-3.0) y OmniVoice (CC-BY-NC, uso no comercial).
        </p>
      </footer>
    </>
  )
}

export default function App() {
  return (
    <EngineProvider>
      <Shell />
    </EngineProvider>
  )
}
