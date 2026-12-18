import { useEffect, useState } from 'react'
import { getServerInfo } from '../../api/consents'
import { MODEL_REPO, getLicenceDetails, getLiveSysinfo } from '../../api/engine'
import type { LicenceDetails, LiveSysinfo, ServerInfo } from '../../api/types'
import { Badge } from '../../components/Notice'
import { usePoll } from '../../hooks/usePoll'
import { deviceLabel, useEngine } from '../../lib/engineContext'
import { formatDate, formatGb, formatNumber } from '../../lib/format'

function Meter({ label, value, max, unit }: { label: string; value: number | null | undefined; max?: number | null; unit: string }) {
  const has = value !== null && value !== undefined && Number.isFinite(value)
  const pct = has && max ? Math.min(100, (value / max) * 100) : has && unit === '%' ? Math.min(100, value) : null
  const text = !has
    ? '—'
    : unit === '%'
      ? `${formatNumber(value, 0)} %`
      : `${formatNumber(value, 1)} ${unit}${max ? ` de ${formatNumber(max, 1)} ${unit}` : ''}`
  return (
    <div className="sys-meter">
      <div className="sys-meter__head">
        <span>{label}</span>
        <span className="muted">{text}</span>
      </div>
      <div
        className="progress progress--thin"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct === null ? undefined : Math.round(pct)}
        aria-valuetext={text}
      >
        <span className="progress__bar" style={{ width: `${pct ?? 0}%` }} />
      </div>
    </div>
  )
}

const MODEL_STATUS_TEXT: Record<string, string> = {
  ready: 'En memoria, listo para generar',
  loading: 'Cargando en memoria…',
  idle: 'En reposo (se carga al generar)',
}

const SETUP_TEXT: Record<string, string> = {
  unknown: 'Comprobando…',
  missing: 'No instalado',
  installing: 'Instalando…',
  licence: 'Instalado · licencia pendiente de aceptar',
  ready: 'Instalado y licencia aceptada',
  error: 'Error al comprobar',
}

export function SystemPage() {
  const { connection, system, health, setup, modelStatus, acceptance } = useEngine()
  const up = connection === 'up'
  const [live, setLive] = useState<LiveSysinfo | null>(null)
  const [licence, setLicence] = useState<LicenceDetails | null>(null)
  const [server, setServer] = useState<ServerInfo | null>(null)

  usePoll(
    async (signal) => {
      const info = await getLiveSysinfo(signal)
      if (!signal.aborted) setLive(info)
    },
    3_000,
    up,
  )

  useEffect(() => {
    getServerInfo()
      .then(setServer)
      .catch(() => setServer(null))
  }, [connection])

  useEffect(() => {
    if (!up) return
    let alive = true
    getLicenceDetails()
      .then((d) => {
        if (alive) setLicence(d)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [up, acceptance?.accepted])

  const dev = deviceLabel(system, health)
  const isGpu = (system?.device ?? '').toLowerCase().startsWith('cuda')
  const totalVram = live?.total_vram || system?.vram_total_gb || null
  const acc = licence?.acceptance ?? acceptance

  return (
    <div className="page">
      <div className="page__head">
        <h1 tabIndex={-1}>Sistema</h1>
        <p className="muted">Estado del motor de voz local y del hardware que usa.</p>
      </div>

      <div className="sys-grid">
        <section className="card" aria-labelledby="sys-engine">
          <h2 id="sys-engine" className="card__title">
            Motor
          </h2>
          <dl className="facts facts--list">
            <div>
              <dt>Estado</dt>
              <dd>
                {connection === 'up' ? (
                  <Badge tone="ok">En marcha</Badge>
                ) : connection === 'starting' ? (
                  <Badge tone="warn">Arrancando</Badge>
                ) : connection === 'down' ? (
                  <Badge tone="bad">Detenido</Badge>
                ) : (
                  <Badge>Comprobando</Badge>
                )}
              </dd>
            </div>
            <div>
              <dt>Dispositivo</dt>
              <dd>
                {dev ?? '—'} {system?.device ? <span className="muted">({system.device})</span> : null}
              </dd>
            </div>
            <div>
              <dt>Versión del motor</dt>
              <dd>
                VoiceStudio {system?.app_version || health?.version || '—'}
                {system?.build_commit && system.build_commit !== 'unknown' ? (
                  <span className="muted"> · {system.build_commit}</span>
                ) : null}
              </dd>
            </div>
            <div>
              <dt>VozPropia</dt>
              <dd>{server?.version ? `v${server.version}` : '—'}</dd>
            </div>
            <div>
              <dt>Datos del motor</dt>
              <dd>
                <code className="path">{system?.data_dir || '—'}</code>
              </dd>
            </div>
            <div>
              <dt>Audios generados</dt>
              <dd>
                <code className="path">{system?.outputs_dir || '—'}</code>
              </dd>
            </div>
            <div>
              <dt>ffmpeg</dt>
              <dd>{system ? (system.ffmpeg_ok ? 'Disponible' : 'No encontrado (solo afecta a MP3)') : '—'}</dd>
            </div>
          </dl>
        </section>

        <section className="card" aria-labelledby="sys-hw">
          <h2 id="sys-hw" className="card__title">
            Hardware en vivo
          </h2>
          {!isGpu && up ? (
            <p className="hint">
              El motor está usando la CPU. Funciona, pero cada generación será varias veces más lenta que con una GPU
              NVIDIA.
            </p>
          ) : null}
          <div className="stack">
            <p>
              <strong>{live?.gpu_name || system?.gpu_name || 'Sin GPU dedicada'}</strong>
            </p>
            {isGpu || live?.total_vram ? (
              <>
                <Meter label="Memoria de vídeo (VRAM)" value={live?.vram} max={totalVram} unit="GB" />
                <Meter label="Uso de GPU" value={live?.gpu_utilization ?? null} unit="%" />
              </>
            ) : null}
            <Meter label="CPU" value={live?.cpu} unit="%" />
            <Meter label="Memoria RAM" value={live?.ram} max={live?.total_ram || system?.ram_total_gb} unit="GB" />
            <p className="hint">
              {system?.cpu_model ? `${system.cpu_model} · ` : ''}
              {system?.ram_total_gb ? `${formatGb(system.ram_total_gb)} de RAM` : ''}
            </p>
          </div>
        </section>

        <section className="card" aria-labelledby="sys-model">
          <h2 id="sys-model" className="card__title">
            Modelo de voz
          </h2>
          <dl className="facts facts--list">
            <div>
              <dt>Modelo</dt>
              <dd>
                OmniVoice <code>{MODEL_REPO}</code>
              </dd>
            </div>
            <div>
              <dt>Instalación</dt>
              <dd>{up ? SETUP_TEXT[setup] : '—'}</dd>
            </div>
            <div>
              <dt>Estado</dt>
              <dd aria-live="polite">
                {modelStatus ? (MODEL_STATUS_TEXT[modelStatus.status] ?? modelStatus.status) : '—'}
                {modelStatus?.error ? <span className="form-error"> {modelStatus.error}</span> : null}
              </dd>
            </div>
            <div>
              <dt>Licencia</dt>
              <dd>
                {acc?.license ?? licence?.info.license ?? 'CC-BY-NC'}{' '}
                {acc?.accepted ? (
                  <Badge tone="ok">Aceptada{acc.accepted_at ? ` el ${formatDate(acc.accepted_at)}` : ''}</Badge>
                ) : (
                  <Badge tone="warn">Pendiente</Badge>
                )}
              </dd>
            </div>
            {licence?.info.source_url ? (
              <div>
                <dt>Ficha del modelo</dt>
                <dd>
                  <a href={licence.info.source_url} target="_blank" rel="noopener noreferrer">
                    Ver licencia y ficha original
                  </a>
                </dd>
              </div>
            ) : null}
          </dl>
        </section>

        <section className="card" aria-labelledby="sys-ethics">
          <h2 id="sys-ethics" className="card__title">
            Uso responsable
          </h2>
          <ul className="bullets">
            <li>Clona solo tu propia voz o la de personas que te hayan dado autorización expresa.</li>
            <li>No uses voces clonadas para suplantar, engañar, cometer fraude ni difamar.</li>
            <li>Avisa de que el audio es sintético cuando se lo muestres a otras personas.</li>
            <li>Los pesos de OmniVoice son de uso no comercial (CC-BY-NC).</li>
            <li>
              Todo se procesa en este equipo: las muestras, las voces y los audios no salen de él. El registro de
              consentimientos se guarda en <code>data/consents.json</code>.
            </li>
            <li>Si el titular de una voz te lo pide, bórrala desde «Mis voces».</li>
          </ul>
        </section>
      </div>
    </div>
  )
}
