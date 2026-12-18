import { Icon } from './Icon'

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="stepper" aria-label="Pasos para crear una voz">
      {steps.map((label, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'todo'
        return (
          <li key={label} className={`stepper__item is-${state}`} aria-current={state === 'current' ? 'step' : undefined}>
            <span className="stepper__dot" aria-hidden="true">
              {state === 'done' ? <Icon name="check" size={14} /> : i + 1}
            </span>
            <span className="stepper__label">
              {label}
              <span className="visually-hidden">
                {state === 'done' ? ' (completado)' : state === 'current' ? ' (paso actual)' : ''}
              </span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
