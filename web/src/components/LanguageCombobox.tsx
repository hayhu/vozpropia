import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { normalizeSearch, type LanguageOption } from '../lib/languages'
import { Icon } from './Icon'

interface Props {
  label: string
  options: LanguageOption[]
  /** Values pinned in a "Frecuentes" group while the search box is empty. */
  frequent: string[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  describedBy?: string
}

interface Group {
  title: string
  items: LanguageOption[]
}

/**
 * Searchable single-select (WAI-ARIA combobox pattern with a listbox popup):
 * type to filter, ↑/↓ to move, Enter to choose, Esc to close.
 */
export function LanguageCombobox({ label, options, frequent, value, onChange, disabled, describedBy }: Props) {
  const id = useId()
  const listId = `${id}-list`
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  const selected = options.find((o) => o.value === value) ?? null

  const groups = useMemo<Group[]>(() => {
    const q = normalizeSearch(query.trim())
    if (!q) {
      const byValue = new Map(options.map((o) => [o.value, o]))
      const pinned = frequent.map((v) => byValue.get(v)).filter((o): o is LanguageOption => !!o)
      return [
        { title: 'Frecuentes', items: pinned },
        { title: `Todos los idiomas (${options.length})`, items: options },
      ].filter((g) => g.items.length)
    }
    const starts: LanguageOption[] = []
    const contains: LanguageOption[] = []
    for (const o of options) {
      const label = normalizeSearch(o.label)
      if (label.startsWith(q) || normalizeSearch(o.native ?? '').startsWith(q) || o.value.startsWith(q) || o.code === q) {
        starts.push(o)
      } else if (o.search.includes(q)) {
        contains.push(o)
      }
    }
    return [{ title: 'Resultados', items: [...starts, ...contains] }]
  }, [options, frequent, query])

  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups])
  const optionId = (i: number) => `${id}-opt-${i}`

  useEffect(() => {
    if (!open) return
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  const openList = () => {
    if (disabled) return
    setOpen(true)
    setQuery('')
    const idx = flat.findIndex((o) => o.value === value)
    setActive(idx >= 0 ? idx : 0)
  }

  const choose = (o: LanguageOption | undefined) => {
    if (!o) return
    onChange(o.value)
    setOpen(false)
    setQuery('')
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) {
        openList()
        return
      }
      const delta = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => Math.max(0, Math.min(flat.length - 1, i + delta)))
    } else if (e.key === 'PageDown' || e.key === 'PageUp') {
      if (!open) return
      e.preventDefault()
      const delta = e.key === 'PageDown' ? 8 : -8
      setActive((i) => Math.max(0, Math.min(flat.length - 1, i + delta)))
    } else if (e.key === 'Enter') {
      if (open) {
        e.preventDefault()
        choose(flat[active])
      }
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault()
        setOpen(false)
        setQuery('')
      }
    } else if (e.key === 'Tab') {
      setOpen(false)
      setQuery('')
    }
  }

  let index = -1
  return (
    <div className="combo">
      <label htmlFor={`${id}-input`}>{label}</label>
      <div className={open ? 'combo__control is-open' : 'combo__control'}>
        <input
          ref={inputRef}
          id={`${id}-input`}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && flat.length ? optionId(active) : undefined}
          aria-describedby={describedBy}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          placeholder={open ? 'Escribe para buscar un idioma…' : undefined}
          value={open ? query : selected ? selected.label : value}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
            if (!open) setOpen(true)
          }}
          onClick={() => (open ? undefined : openList())}
          onKeyDown={onKeyDown}
          onBlur={() => {
            setOpen(false)
            setQuery('')
          }}
        />
        <button
          type="button"
          className="combo__toggle"
          tabIndex={-1}
          aria-hidden="true"
          disabled={disabled}
          onMouseDown={(e) => {
            e.preventDefault()
            if (open) setOpen(false)
            else {
              openList()
              inputRef.current?.focus()
            }
          }}
        >
          <Icon name="chevron" size={16} />
        </button>
      </div>
      {open ? (
        <div ref={listRef} id={listId} role="listbox" aria-label={label} className="combo__list">
          {flat.length === 0 ? (
            <p className="combo__empty">Ningún idioma coincide con «{query}».</p>
          ) : (
            groups.map((g) => (
              <div key={g.title} role="group" aria-label={g.title}>
                <p className="combo__group" aria-hidden="true">
                  {g.title}
                </p>
                {g.items.map((o) => {
                  index += 1
                  const i = index
                  const isActive = i === active
                  const isSelected = o.value === value
                  return (
                    <div
                      key={`${g.title}-${o.value}`}
                      id={optionId(i)}
                      data-index={i}
                      role="option"
                      aria-selected={isSelected}
                      className={`combo__option${isActive ? ' is-active' : ''}${isSelected ? ' is-selected' : ''}`}
                      onMouseDown={(e) => {
                        e.preventDefault()
                        choose(o)
                      }}
                      onMouseMove={() => (isActive ? undefined : setActive(i))}
                    >
                      <span>{o.label}</span>
                      {o.native ? <span className="combo__native">{o.native}</span> : null}
                      {isSelected ? <Icon name="check" size={15} /> : null}
                    </div>
                  )
                })}
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  )
}
