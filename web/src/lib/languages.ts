// Languages. The engine resolves `language` by picker name ("spanish",
// "portuguese (brazil)") or ISO code through OmniVoice's lang_map; "Auto"
// lets it detect from the text. Names come from GET /engines/tts
// (`supported_language_names` of the active backend); LANGUAGE_CODES maps
// them to ISO codes so we can label them in Spanish with Intl.DisplayNames.
import { LANGUAGE_CODES } from './languageCodes'

export interface LanguageOption {
  /** What is sent to the engine (lowercase picker name). */
  value: string
  /** ISO 639 / BCP-47 code ("" when unknown). */
  code: string
  /** Spanish label ("Francés"). */
  label: string
  /** Endonym ("Français") when it differs from the label. */
  native: string | null
  /** Accent-free lowercase haystack for type-to-filter. */
  search: string
}

/** Short list for the language of the reference sample (wizard). */
export const SAMPLE_LANGUAGES: { value: string; label: string }[] = [
  { value: 'Spanish', label: 'Español' },
  { value: 'Catalan', label: 'Catalán' },
  { value: 'Galician', label: 'Gallego' },
  { value: 'Basque', label: 'Euskera' },
  { value: 'English', label: 'Inglés' },
  { value: 'Portuguese', label: 'Portugués' },
  { value: 'French', label: 'Francés' },
  { value: 'Italian', label: 'Italiano' },
  { value: 'German', label: 'Alemán' },
]

export const AUTO_LANGUAGE = { value: 'Auto', label: 'Detectar automáticamente' }
export const DEFAULT_SAMPLE_LANGUAGE = 'Spanish'
export const DEFAULT_OUTPUT_LANGUAGE = 'spanish'

/** Pinned at the top of the output-language picker, in this order. */
export const FREQUENT_LANGUAGES = [
  'spanish',
  'english',
  'french',
  'german',
  'italian',
  'portuguese',
  'catalan',
  'galician',
  'basque',
  'chinese',
  'japanese',
  'arabic',
  'korean',
  'russian',
  'dutch',
  'hindi',
]

// Codes the engine uses for a specific variety that CLDR names better by
// their macrolanguage (arb → "árabe", npi → "nepalí").
const DISPLAY_CODE: Record<string, string> = { arb: 'ar', npi: 'ne', cmn: 'zh', kmr: 'ku' }

const esNames = (() => {
  try {
    return new Intl.DisplayNames(['es'], { type: 'language', fallback: 'none' })
  } catch {
    return null
  }
})()

const nativeCache = new Map<string, string | null>()

function capitalize(s: string): string {
  return s.charAt(0).toLocaleUpperCase('es-ES') + s.slice(1)
}

function titleCase(name: string): string {
  return name.replace(/(^|[\s(-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toLocaleUpperCase('en'))
}

export function normalizeSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

function spanishName(code: string): string | null {
  if (!code || !esNames) return null
  const c = DISPLAY_CODE[code] ?? code
  try {
    const name = esNames.of(c)
    return name && name.toLowerCase() !== c.toLowerCase() ? capitalize(name) : null
  } catch {
    return null
  }
}

function nativeName(code: string): string | null {
  if (!code) return null
  const c = DISPLAY_CODE[code] ?? code
  if (nativeCache.has(c)) return nativeCache.get(c) ?? null
  let name: string | null = null
  try {
    const dn = new Intl.DisplayNames([c], { type: 'language', fallback: 'none' })
    const n = dn.of(c)
    name = n && n.toLowerCase() !== c.toLowerCase() ? capitalize(n) : null
  } catch {
    name = null
  }
  nativeCache.set(c, name)
  return name
}

export function codeFor(value: string | null | undefined): string {
  if (!value) return ''
  const v = value.trim().toLowerCase()
  if (LANGUAGE_CODES[v]) return LANGUAGE_CODES[v]
  if (/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(v)) return v // already a code
  return ''
}

/** "fr" for "french", "pt" for "portuguese (brazil)". */
export function baseCode(value: string | null | undefined): string {
  const c = codeFor(value).split('-')[0]
  return DISPLAY_CODE[c] ?? c
}

// Engine names that share a code with another entry: give them their own name.
const LABEL_OVERRIDES: Record<string, string> = {
  'chinese (simplified)': 'Chino simplificado',
  'chinese (traditional)': 'Chino tradicional',
  mandarin: 'Chino mandarín',
  tagalog: 'Tagalo',
}

export function languageLabel(value: string | null | undefined): string {
  if (!value || value.trim().toLowerCase() === 'auto') return 'Automático'
  const code = codeFor(value)
  const v = value.trim().toLowerCase()
  if (LABEL_OVERRIDES[v]) return LABEL_OVERRIDES[v]
  // Variants: "portuguese (brazil)" → "Portugués (Brasil)".
  if (code.includes('-') && esNames) {
    try {
      const n = esNames.of(code)
      if (n) return capitalize(n)
    } catch {
      /* fall through */
    }
  }
  return spanishName(code) ?? titleCase(v)
}

/** Picker options for a list of engine language names, sorted in Spanish. */
export function buildLanguageOptions(names: string[]): LanguageOption[] {
  const seen = new Set<string>()
  const raw: LanguageOption[] = []
  for (const name of names) {
    const value = name.trim().toLowerCase()
    if (!value || value === 'auto' || seen.has(value)) continue
    seen.add(value)
    const code = codeFor(value)
    const label = languageLabel(value)
    const native = nativeName(code)
    raw.push({
      value,
      code,
      label,
      native: native && native !== label ? native : null,
      search: '',
    })
  }
  // Several engine names can share a code ("chinese", "mandarin"): keep them
  // distinguishable by adding the engine's own name.
  const counts = new Map<string, number>()
  for (const o of raw) counts.set(o.label, (counts.get(o.label) ?? 0) + 1)
  for (const o of raw) {
    if ((counts.get(o.label) ?? 0) > 1 && normalizeSearch(o.label) !== normalizeSearch(o.value)) {
      o.label = `${o.label} (${titleCase(o.value)})`
    }
    o.search = normalizeSearch(`${o.label} ${o.native ?? ''} ${o.value} ${o.code}`)
  }
  return raw.sort((a, b) => a.label.localeCompare(b.label, 'es'))
}

/** Every name the pinned engine knows: used when /engines/tts is unavailable. */
export const FALLBACK_LANGUAGE_NAMES = Object.keys(LANGUAGE_CODES)
