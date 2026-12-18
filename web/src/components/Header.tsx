import { deviceLabel, useEngine } from '../lib/engineContext'
import { ROUTES } from '../lib/router'
import { Icon, type IconName } from './Icon'

const NAV: { path: string; label: string; icon: IconName }[] = [
  { path: ROUTES.studio, label: 'Estudio', icon: 'wave' },
  { path: ROUTES.voices, label: 'Mis voces', icon: 'library' },
  { path: ROUTES.history, label: 'Historial', icon: 'clock' },
  { path: ROUTES.system, label: 'Sistema', icon: 'chip' },
]

export function Logo() {
  return (
    <svg className="logo" width="28" height="28" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="var(--surface-3)" />
      <g stroke="var(--accent)" strokeWidth="2.6" strokeLinecap="round">
        <path d="M8 13v6" />
        <path d="M13 9v14" />
        <path d="M18 6v20" />
        <path d="M23 11v10" />
      </g>
    </svg>
  )
}

export function StatusPill() {
  const { connection, system, health, setup, modelStatus } = useEngine()
  let tone: 'ok' | 'warn' | 'bad' | 'neutral' = 'neutral'
  let text = 'Comprobando motor…'
  if (connection === 'down') {
    tone = 'bad'
    text = 'Motor detenido'
  } else if (connection === 'starting') {
    tone = 'warn'
    text = 'Arrancando…'
  } else if (connection === 'up') {
    tone = 'ok'
    const dev = deviceLabel(system, health)
    text = dev ? `Motor listo · ${dev}` : 'Motor listo'
  }

  let model: string | null = null
  if (connection === 'up') {
    if (setup === 'missing') model = 'Falta el modelo'
    else if (setup === 'installing') model = 'Instalando modelo…'
    else if (setup === 'licence') model = 'Licencia pendiente'
    else if (setup === 'ready' && modelStatus) {
      model =
        modelStatus.status === 'ready'
          ? 'Modelo en memoria'
          : modelStatus.status === 'loading'
            ? 'Cargando modelo…'
            : 'Modelo en reposo'
    }
  }

  return (
    <div className="status" role="status" aria-live="polite">
      <span className={`pill pill--${tone}`}>
        <span className="pill__dot" aria-hidden="true" />
        <span className="pill__text">{text}</span>
      </span>
      {model ? <span className="status__model">{model}</span> : null}
    </div>
  )
}

export function Header({ currentPath }: { currentPath: string }) {
  return (
    <header className="topbar">
      <div className="topbar__inner">
        <a className="brand" href={`#${ROUTES.studio}`} aria-label="VozPropia, ir al Estudio">
          <Logo />
          <span className="brand__name">VozPropia</span>
        </a>
        <nav className="nav" aria-label="Secciones">
          {NAV.map((item) => {
            const active = currentPath === item.path || currentPath.startsWith(`${item.path}/`)
            return (
              <a
                key={item.path}
                href={`#${item.path}`}
                className={active ? 'nav__link is-active' : 'nav__link'}
                aria-current={active ? 'page' : undefined}
              >
                <Icon name={item.icon} size={16} />
                <span>{item.label}</span>
              </a>
            )
          })}
        </nav>
        <StatusPill />
      </div>
    </header>
  )
}
