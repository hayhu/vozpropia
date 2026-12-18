import { useId } from 'react'
import type { ConsentDraft } from '../lib/consent'

interface Props {
  value: ConsentDraft
  onChange: (next: ConsentDraft) => void
  showErrors?: boolean
  problems?: string[]
}

export function ConsentForm({ value, onChange, showErrors = false, problems = [] }: Props) {
  const id = useId()
  const set = (patch: Partial<ConsentDraft>) => onChange({ ...value, ...patch })
  const nameMissing = showErrors && !value.ownerName.trim()
  const noteMissing = showErrors && value.relationship === 'authorized' && value.note.trim().length < 10

  return (
    <div className="stack">
      <div className="field">
        <label htmlFor={`${id}-owner`}>Titular de la voz</label>
        <input
          id={`${id}-owner`}
          type="text"
          autoComplete="name"
          maxLength={200}
          value={value.ownerName}
          onChange={(e) => set({ ownerName: e.target.value })}
          aria-invalid={nameMissing || undefined}
          aria-describedby={`${id}-owner-hint`}
          placeholder="Nombre y apellidos de la persona a la que pertenece la voz"
        />
        <p id={`${id}-owner-hint`} className="hint">
          La persona cuya voz se va a clonar, aunque seas tú.
        </p>
      </div>

      <fieldset className="field">
        <legend>¿Qué relación tienes con esta voz?</legend>
        <div className="choice-grid">
          <label className={value.relationship === 'self' ? 'choice is-selected' : 'choice'}>
            <input
              type="radio"
              name={`${id}-rel`}
              checked={value.relationship === 'self'}
              onChange={() => set({ relationship: 'self' })}
            />
            <span>
              <strong>Es mi propia voz</strong>
              <small>Soy la persona que aparece en la grabación.</small>
            </span>
          </label>
          <label className={value.relationship === 'authorized' ? 'choice is-selected' : 'choice'}>
            <input
              type="radio"
              name={`${id}-rel`}
              checked={value.relationship === 'authorized'}
              onChange={() => set({ relationship: 'authorized' })}
            />
            <span>
              <strong>Tengo autorización expresa del titular</strong>
              <small>La persona me ha permitido clonar su voz para este uso.</small>
            </span>
          </label>
        </div>
      </fieldset>

      {value.relationship === 'authorized' ? (
        <div className="field">
          <label htmlFor={`${id}-note`}>Describe la autorización</label>
          <textarea
            id={`${id}-note`}
            rows={3}
            maxLength={2000}
            required
            value={value.note}
            onChange={(e) => set({ note: e.target.value })}
            aria-invalid={noteMissing || undefined}
            aria-describedby={`${id}-note-hint`}
            placeholder="Ej.: Autorización escrita de Ana Pérez del 3 de marzo de 2026 para locuciones de formación interna."
          />
          <p id={`${id}-note-hint`} className="hint">
            Quién la dio, cuándo, cómo (por escrito, correo…) y para qué uso. Queda guardado solo en este equipo.
          </p>
        </div>
      ) : null}

      <label className="check">
        <input type="checkbox" checked={value.accepted} onChange={(e) => set({ accepted: e.target.checked })} />
        <span>
          Me comprometo a un <strong>uso responsable</strong>: no usaré esta voz para suplantar a nadie, engañar, cometer
          fraude, difamar ni crear contenido sin el conocimiento del titular, y retiraré la voz si el titular lo pide.
        </span>
      </label>

      {showErrors && problems.length ? (
        <ul className="form-error-list" role="alert">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
