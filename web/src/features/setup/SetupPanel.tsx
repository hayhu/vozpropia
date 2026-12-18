import { MODEL_REPO, MODEL_SIZE_GB } from '../../api/engine'
import { Icon } from '../../components/Icon'
import { Notice, Spinner } from '../../components/Notice'
import type { ModelSetup } from '../../hooks/useModelSetup'
import { useEngine } from '../../lib/engineContext'
import { ModelSetupCard, type ModelCopy } from './ModelCards'

/**
 * Shown above the current page when the engine drops after having been up:
 * the page stays mounted so nothing typed or recorded is lost.
 */
export function EngineLostBanner() {
  const { connection, serverDown } = useEngine()
  const restarting = connection === 'starting'
  return (
    <div className="engine-lost">
      <Notice
        tone="warn"
        role="status"
        title={
          restarting
            ? 'El motor de voz se está reiniciando…'
            : serverDown
              ? 'VozPropia no responde'
              : 'Se ha perdido la conexión con el motor de voz'
        }
      >
        <span className="spinner" aria-hidden="true" /> Reintentando cada pocos segundos. Tu trabajo en esta página se
        conserva; podrás continuar en cuanto vuelva. Si no vuelve, revisa la ventana donde arrancaste VozPropia o mira{' '}
        <a href="#/sistema">Sistema</a>.
      </Notice>
    </div>
  )
}

/** Full-page screen while the engine is not reachable or still booting. */
export function EngineDownScreen() {
  const { connection, serverDown, health } = useEngine()
  if (connection === 'starting') {
    return (
      <section className="gate" aria-labelledby="gate-title">
        <div className="gate__card">
          <span className="gate__icon gate__icon--warn">
            <span className="spinner spinner--lg" aria-hidden="true" />
          </span>
          <h1 id="gate-title">El motor de voz está arrancando</h1>
          <p className="lead">
            Suele tardar entre 10 y 40 segundos la primera vez. Esta pantalla se actualizará sola.
          </p>
          {health?.label ? (
            <p className="muted" aria-live="polite">
              {health.label}
            </p>
          ) : null}
        </div>
      </section>
    )
  }
  if (connection === 'checking') {
    return (
      <section className="gate" aria-busy="true">
        <div className="gate__card">
          <Spinner label="Comprobando el motor de voz…" />
        </div>
      </section>
    )
  }
  return (
    <section className="gate" aria-labelledby="gate-title">
      <div className="gate__card">
        <span className="gate__icon gate__icon--bad">
          <Icon name="terminal" size={28} />
        </span>
        <h1 id="gate-title">{serverDown ? 'VozPropia no responde' : 'El motor de voz no está en marcha'}</h1>
        <p className="lead">
          VozPropia funciona 100 % en tu equipo. Para empezar, arranca el motor y la aplicación con un solo comando:
        </p>
        <ol className="gate__steps">
          <li>Abre PowerShell en la carpeta de VozPropia.</li>
          <li>
            Ejecuta <code className="kbd">.\start.ps1</code>
          </li>
          <li>Deja la ventana abierta mientras uses la aplicación.</li>
        </ol>
        <p className="muted gate__retry" aria-live="polite">
          <span className="spinner" aria-hidden="true" /> Reintentando automáticamente cada pocos segundos…
        </p>
        {serverDown ? (
          <p className="hint">
            Si es la primera vez, instala antes las dependencias con <code className="kbd">.\install.ps1</code>.
          </p>
        ) : null}
      </div>
    </section>
  )
}

const OMNIVOICE_COPY: ModelCopy = {
  name: 'OmniVoice',
  sizeGb: MODEL_SIZE_GB,
  // The catalogue says 2.4 GB; the real download measured ~3.0 GB.
  sizeLabel: '≈2,4–3 GB',
  installEyebrow: 'Paso previo · solo una vez',
  installTitle: 'Instala el modelo de clonación de voz',
  intro: (
    <p>
      VozPropia usa <strong>OmniVoice</strong>, un modelo abierto que clona una voz a partir de unos segundos de audio y
      la hace hablar en cientos de idiomas. Se descarga una vez de Hugging Face y después todo funciona sin conexión.
    </p>
  ),
  licenceWarning:
    'La licencia CC-BY-NC de OmniVoice no permite usar el modelo ni sus resultados con fines comerciales. Te pediremos que la aceptes antes de generar audio.',
  licenceEyebrow: 'Último paso',
  licenceTitle: 'Acepta la licencia del modelo',
  defaultCredit: 'OmniVoice — Han Zhu y coautores',
  outputsNoun: 'los audios generados',
  extraBullet: (
    <>
      <Icon name="shield" /> Solo clonarás voces propias o con autorización expresa del titular.
    </>
  ),
}

/** Shown instead of Estudio / Nueva voz until the model is usable. */
export function SetupPanel() {
  const engine = useEngine()
  const { setup, setupError, refreshSetup } = engine
  const ms: ModelSetup = {
    repoId: MODEL_REPO,
    setup,
    setupError,
    model: engine.model,
    acceptance: engine.acceptance,
    installJob: engine.installJob,
    refresh: refreshSetup,
    install: engine.startInstall,
    accept: engine.acceptModelLicence,
  }
  return (
    <section className="setup" aria-live="polite">
      {setup === 'unknown' ? <Spinner label="Comprobando el modelo de voz…" /> : null}
      <ModelSetupCard ms={ms} copy={OMNIVOICE_COPY} />
      {setup === 'error' ? (
        <Notice
          tone="bad"
          title="No se ha podido comprobar el modelo"
          role="alert"
          action={
            <button type="button" className="btn btn--ghost" onClick={() => void refreshSetup()}>
              Reintentar
            </button>
          }
        >
          {setupError}
        </Notice>
      ) : null}
    </section>
  )
}

/** Slim banner for pages that work without the model. */
export function SetupBanner() {
  const { connection, setup } = useEngine()
  if (connection !== 'up' || setup === 'ready' || setup === 'unknown') return null
  const text =
    setup === 'installing'
      ? 'Se está instalando el modelo de voz.'
      : setup === 'licence'
        ? 'Falta aceptar la licencia del modelo para poder generar audio.'
        : setup === 'missing'
          ? 'Falta instalar el modelo de voz para poder clonar y generar.'
          : 'Hay un problema con el modelo de voz.'
  return (
    <Notice
      tone={setup === 'installing' ? 'info' : 'warn'}
      title={text}
      action={
        <a className="btn btn--ghost btn--sm" href="#/estudio">
          {setup === 'installing' ? 'Ver progreso' : 'Preparar ahora'}
        </a>
      }
    />
  )
}
