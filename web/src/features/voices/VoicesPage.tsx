import { useEffect, useId, useRef, useState } from 'react'
import { createConsent } from '../../api/consents'
import { attestProfile, deleteProfile, profileAudioUrl, updateProfile } from '../../api/engine'
import { errorMessage } from '../../api/http'
import type { ConsentRecord, Profile } from '../../api/types'
import { ConsentForm } from '../../components/ConsentForm'
import { Icon } from '../../components/Icon'
import { ConfirmDialog, Modal } from '../../components/Modal'
import { Badge, EmptyState, Notice, Spinner } from '../../components/Notice'
import { isDemo, useProfiles } from '../../hooks/useProfiles'
import { EMPTY_CONSENT, attestationBasis, consentProblems, toConsentInput, type ConsentDraft } from '../../lib/consent'
import { formatDate } from '../../lib/format'
import { languageLabel } from '../../lib/languages'
import { ROUTES, href } from '../../lib/router'
import { SetupBanner } from '../setup/SetupPanel'

interface CardProps {
  profile: Profile
  consent: ConsentRecord | undefined
  /** The consent register could not be read. */
  consentUnknown: boolean
  highlighted: boolean
  onRename: () => void
  onDelete: () => void
  onRegisterConsent: () => void
}

function VoiceCard({ profile: p, consent, consentUnknown, highlighted, onRename, onDelete, onRegisterConsent }: CardProps) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [highlighted])
  const demo = isDemo(p)
  const hasAudio = !!p.audio_url

  return (
    <article ref={ref} className={highlighted ? 'card voice-card is-highlighted' : 'card voice-card'} aria-labelledby={`voice-${p.id}`}>
      <header className="voice-card__head">
        <span className="voice-card__avatar" aria-hidden="true">
          {p.name.trim().charAt(0).toUpperCase() || '?'}
        </span>
        <div className="voice-card__title">
          <h2 id={`voice-${p.id}`}>{p.name}</h2>
          <p className="muted">
            {languageLabel(p.language)} · {formatDate(p.created_at)}
          </p>
        </div>
      </header>

      <div className="badges">
        {demo ? <Badge>Demo</Badge> : null}
        {p.kind === 'design' ? <Badge>Diseñada</Badge> : null}
        {!demo && !p.ref_text?.trim() ? (
          <Badge tone="warn">
            <Icon name="alert" size={13} /> Sin transcripción
          </Badge>
        ) : null}
        {consent ? (
          <Badge tone="ok">
            <Icon name="shield" size={13} /> Consentimiento registrado
          </Badge>
        ) : demo || consentUnknown ? null : (
          <Badge tone="warn">
            <Icon name="alert" size={13} /> Sin registro de consentimiento
          </Badge>
        )}
      </div>

      {consent ? (
        <p className="voice-card__owner">
          <span className="muted">Titular:</span> {consent.owner_name}{' '}
          <span className="muted">
            · {consent.relationship === 'self' ? 'su propia voz' : 'con autorización'} · {formatDate(consent.created_at)}
          </span>
        </p>
      ) : consentUnknown && !demo ? (
        <p className="voice-card__owner muted">No se ha podido leer el registro de consentimientos.</p>
      ) : !demo ? (
        <div className="voice-card__owner stack-sm">
          <p className="muted">Creada fuera de VozPropia o sin registro. Registra quién autorizó esta voz.</p>
          <button type="button" className="btn btn--ghost btn--sm voice-card__register" onClick={onRegisterConsent}>
            <Icon name="shield" size={16} /> Registrar consentimiento
          </button>
        </div>
      ) : (
        <p className="voice-card__owner muted">Voz de demostración incluida con el motor.</p>
      )}

      {hasAudio ? (
        <audio className="player player--compact" controls preload="none" src={profileAudioUrl(p)} aria-label={`Muestra de referencia de ${p.name}`} />
      ) : (
        <p className="hint">Sin muestra de referencia.</p>
      )}

      <footer className="voice-card__actions">
        <a className="btn btn--ghost btn--sm" href={href(ROUTES.studio, { voz: p.id })}>
          <Icon name="sparkle" size={16} /> Usar en Estudio
        </a>
        <span className="spacer" />
        <button type="button" className="icon-btn" onClick={onRename} aria-label={`Editar ${p.name}`} title="Editar nombre y transcripción">
          <Icon name="edit" />
        </button>
        <button type="button" className="icon-btn icon-btn--danger" onClick={onDelete} aria-label={`Borrar ${p.name}`} title="Borrar">
          <Icon name="trash" />
        </button>
      </footer>
    </article>
  )
}

export function VoicesPage({ highlightId }: { highlightId: string | null }) {
  const { profiles, consents, loading, error, consentsError, reload } = useProfiles()
  const [renaming, setRenaming] = useState<Profile | null>(null)
  const [newName, setNewName] = useState('')
  const [newTranscript, setNewTranscript] = useState('')
  const [deleting, setDeleting] = useState<Profile | null>(null)
  const [registering, setRegistering] = useState<Profile | null>(null)
  const [consentDraft, setConsentDraft] = useState<ConsentDraft>(EMPTY_CONSENT)
  const [showConsentErrors, setShowConsentErrors] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [announce, setAnnounce] = useState('')
  const renameId = useId()

  const closeAll = () => {
    setRenaming(null)
    setDeleting(null)
    setRegistering(null)
    setActionError(null)
    setShowConsentErrors(false)
  }

  const run = async (fn: () => Promise<void>, done: string) => {
    setBusy(true)
    setActionError(null)
    try {
      await fn()
      closeAll()
      setAnnounce(done)
      await reload()
    } catch (err) {
      setActionError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const startEdit = (p: Profile) => {
    setRenaming(p)
    setNewName(p.name)
    setNewTranscript(p.ref_text ?? '')
  }

  const onRenameSubmit = () => {
    const p = renaming
    const name = newName.trim()
    if (!p || !name) return
    const transcript = newTranscript.trim()
    const patch: { name?: string; ref_text?: string } = {}
    if (name !== p.name) patch.name = name
    if (transcript !== (p.ref_text ?? '').trim()) patch.ref_text = transcript
    if (!patch.name && patch.ref_text === undefined) {
      closeAll()
      return
    }
    void run(async () => {
      await updateProfile(p.id, patch)
      // Keep the consent register in step with the new name (POST replaces
      // the record of this profile and keeps its other fields).
      const record = consents.get(p.id)
      if (patch.name && record) {
        await createConsent({
          profile_id: record.profile_id,
          voice_name: name,
          owner_name: record.owner_name,
          relationship: record.relationship,
          authorization_note: record.authorization_note,
          accepted_terms: record.accepted_terms,
        })
      }
    }, patch.name ? `Voz renombrada a «${name}».` : `Transcripción de «${p.name}» guardada.`)
  }

  const onDeleteConfirm = () => {
    const p = deleting
    if (!p) return
    // The consent record is kept as an audit trail.
    void run(async () => {
      await deleteProfile(p.id)
    }, `Voz «${p.name}» borrada.`)
  }

  const consentIssues = consentProblems(consentDraft)
  const onRegisterSubmit = () => {
    const p = registering
    if (!p) return
    if (consentIssues.length) {
      setShowConsentErrors(true)
      return
    }
    void run(async () => {
      await createConsent(toConsentInput(consentDraft, p.id, p.name))
      await attestProfile(p.id, attestationBasis(consentDraft.relationship ?? 'self'))
    }, `Consentimiento registrado para «${p.name}».`)
  }

  const own = profiles.filter((p) => !isDemo(p))
  const demos = profiles.filter(isDemo)

  return (
    <div className="page">
      <div className="page__head page__head--row">
        <div>
          <h1 tabIndex={-1}>
            Mis voces
          </h1>
          <p className="muted">
            {loading && !profiles.length
              ? 'Cargando…'
              : `${own.length} ${own.length === 1 ? 'voz propia' : 'voces propias'}${demos.length ? ` · ${demos.length} de demostración` : ''}`}
          </p>
        </div>
        <a className="btn btn--primary" href={`#${ROUTES.newVoice}`}>
          <Icon name="plus" /> Nueva voz
        </a>
      </div>
      <SetupBanner />
      <p className="visually-hidden" role="status" aria-live="polite">
        {announce}
      </p>

      {error ? (
        <Notice
          tone="bad"
          role="alert"
          title="No se han podido cargar las voces"
          action={
            <button type="button" className="btn btn--ghost" onClick={() => void reload()}>
              Reintentar
            </button>
          }
        >
          {error}
        </Notice>
      ) : null}

      {consentsError && !error ? (
        <Notice
          tone="warn"
          title="No se ha podido leer el registro de consentimientos"
          action={
            <button type="button" className="btn btn--ghost" onClick={() => void reload()}>
              Reintentar
            </button>
          }
        >
          {consentsError}
        </Notice>
      ) : null}

      {loading && !profiles.length && !error ? <Spinner label="Cargando voces…" /> : null}

      {!loading && !error && own.length === 0 ? (
        <EmptyState
          icon="mic"
          title="Aún no has creado ninguna voz"
          action={
            <a className="btn btn--primary btn--lg" href={`#${ROUTES.newVoice}`}>
              <Icon name="plus" /> Crear mi primera voz
            </a>
          }
        >
          En unos 3 minutos: das tu consentimiento, grabas 15 segundos leyendo un texto y VozPropia comprueba la calidad
          por ti.
        </EmptyState>
      ) : null}

      {own.length ? (
        <div className="voice-grid">
          {own.map((p) => (
            <VoiceCard
              key={p.id}
              profile={p}
              consent={consents.get(p.id)}
              consentUnknown={!!consentsError}
              highlighted={p.id === highlightId}
              onRename={() => startEdit(p)}
              onDelete={() => setDeleting(p)}
              onRegisterConsent={() => {
                setRegistering(p)
                setConsentDraft(EMPTY_CONSENT)
              }}
            />
          ))}
        </div>
      ) : null}

      {demos.length ? (
        <section className="stack" aria-labelledby="demo-voices">
          <h2 id="demo-voices" className="section-title">
            Voces de demostración
          </h2>
          <div className="voice-grid">
            {demos.map((p) => (
              <VoiceCard
                key={p.id}
                profile={p}
                consent={consents.get(p.id)}
                consentUnknown={!!consentsError}
                highlighted={p.id === highlightId}
                onRename={() => startEdit(p)}
                onDelete={() => setDeleting(p)}
                onRegisterConsent={() => undefined}
              />
            ))}
          </div>
        </section>
      ) : null}

      <Modal
        open={renaming !== null}
        title="Editar voz"
        onClose={closeAll}
        busy={busy}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={closeAll} disabled={busy}>
              Cancelar
            </button>
            <button type="submit" form={renameId} className="btn btn--primary" disabled={busy || !newName.trim()}>
              {busy ? <span className="spinner" aria-hidden="true" /> : null}
              Guardar
            </button>
          </>
        }
      >
        <form
          id={renameId}
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            onRenameSubmit()
          }}
        >
          <div className="field">
            <label htmlFor={`${renameId}-input`}>Nombre</label>
            <input
              id={`${renameId}-input`}
              type="text"
              maxLength={80}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              data-autofocus
            />
          </div>
          <div className="field">
            <label htmlFor={`${renameId}-text`}>Transcripción de la muestra</label>
            {renaming?.audio_url ? (
              <audio
                className="player player--compact"
                controls
                preload="none"
                src={profileAudioUrl(renaming)}
                aria-label={`Muestra de referencia de ${renaming.name}`}
              />
            ) : null}
            <textarea
              id={`${renameId}-text`}
              rows={4}
              maxLength={2000}
              value={newTranscript}
              onChange={(e) => setNewTranscript(e.target.value)}
              aria-describedby={`${renameId}-text-hint`}
              placeholder="Escribe exactamente lo que se dice en la muestra…"
            />
            <p id={`${renameId}-text-hint`} className="hint">
              Escucha la muestra y escribe palabra por palabra lo que se dice. Sin transcripción, el motor necesita la
              transcripción automática instalada para poder usar esta voz.
            </p>
          </div>
          {actionError ? (
            <p className="form-error" role="alert">
              {actionError}
            </p>
          ) : null}
        </form>
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title="¿Borrar esta voz?"
        message={
          <p>
            Se borrará <strong>«{deleting?.name}»</strong> y su muestra de referencia. Las locuciones ya generadas se
            conservan en el historial y el registro de consentimiento se guarda como constancia. Esta acción no se puede
            deshacer.
          </p>
        }
        confirmLabel="Borrar voz"
        danger
        busy={busy}
        error={actionError}
        onConfirm={onDeleteConfirm}
        onCancel={closeAll}
      />

      <Modal
        open={registering !== null}
        title={`Registrar consentimiento · ${registering?.name ?? ''}`}
        onClose={closeAll}
        busy={busy}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={closeAll} disabled={busy}>
              Cancelar
            </button>
            <button type="button" className="btn btn--primary" onClick={onRegisterSubmit} disabled={busy}>
              {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="shield" />}
              Registrar
            </button>
          </>
        }
      >
        <ConsentForm
          value={consentDraft}
          onChange={setConsentDraft}
          showErrors={showConsentErrors}
          problems={consentIssues}
        />
        {actionError ? (
          <p className="form-error" role="alert">
            {actionError}
          </p>
        ) : null}
      </Modal>
    </div>
  )
}
