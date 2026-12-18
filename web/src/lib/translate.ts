// Local translation (NLLB-200 via the engine's /dub/translate, provider
// "nllb"). Helpers to pick the target code and to split long Spanish text
// into segments NLLB can handle (max_length=400 tokens per segment).
import { baseCode, codeFor } from './languages'
import { NLLB_ALIASES, NLLB_CODES } from './nllbCodes'

export const NLLB_REPO = 'facebook/nllb-200-distilled-600M'
export const NLLB_SIZE_GB = 2.4
export const SOURCE_LANG = 'es'
const MAX_SEGMENT_CHARS = 300

/**
 * The code to send as `target_lang` for a TTS output-language name, or null
 * when NLLB cannot produce it. Mirrors the engine's `_nllb_language()`:
 * ISO aliases first, then a bare ISO-639-3 code with a single NLLB script.
 */
// TTS names whose script matters for the translation but not for speech
// (the TTS engine maps both Chinese scripts to "zh").
const TARGET_OVERRIDES: Record<string, string> = {
  'chinese (traditional)': 'zh-Hant',
}

export function nllbTarget(outputLanguage: string): string | null {
  const override = TARGET_OVERRIDES[outputLanguage.toLowerCase()]
  if (override) return override
  const full = codeFor(outputLanguage).toLowerCase()
  const candidates = [full, baseCode(outputLanguage)]
  for (const c of candidates) {
    if (!c) continue
    if (NLLB_ALIASES[c]) return c
    const matches = NLLB_CODES.filter((code) => code.split('_')[0] === c)
    if (matches.length === 1) return c
  }
  return null
}

export interface Segment {
  id: string
  text: string
}

export interface SegmentPlan {
  segments: Segment[]
  /** Rebuilds the text from translated segments, keeping paragraph breaks. */
  join: (translated: Map<string, string>, targetCode: string) => string
}

// Scripts written without spaces between sentences.
const NO_SPACE = new Set(['zh', 'ja', 'yue', 'th', 'lo', 'km', 'my', 'bo'])

function splitLong(sentence: string): string[] {
  if (sentence.length <= MAX_SEGMENT_CHARS) return [sentence]
  const out: string[] = []
  let rest = sentence
  while (rest.length > MAX_SEGMENT_CHARS) {
    const window = rest.slice(0, MAX_SEGMENT_CHARS)
    let cut = Math.max(window.lastIndexOf(', '), window.lastIndexOf('; '), window.lastIndexOf(': '))
    if (cut < MAX_SEGMENT_CHARS * 0.4) cut = window.lastIndexOf(' ')
    if (cut <= 0) cut = MAX_SEGMENT_CHARS - 1
    out.push(rest.slice(0, cut + 1).trim())
    rest = rest.slice(cut + 1).trim()
  }
  if (rest) out.push(rest)
  return out
}

function sentences(paragraph: string): string[] {
  const parts = paragraph.match(/[^.!?…]+(?:[.!?…]+["»”'’)\]]*)?\s*/g) ?? [paragraph]
  return parts.map((p) => p.trim()).filter(Boolean)
}

/** Paragraphs → sentences grouped up to ~300 characters per segment. */
export function planSegments(text: string): SegmentPlan {
  const pieces = text.split(/(\n+)/) // keep the exact line breaks
  const segments: Segment[] = []
  const layout: (string | string[])[] = [] // separators or lists of segment ids
  pieces.forEach((piece, pi) => {
    if (/^\n+$/.test(piece)) {
      layout.push(piece)
      return
    }
    if (!piece.trim()) return
    const ids: string[] = []
    let current = ''
    const flush = () => {
      if (!current.trim()) return
      const id = `p${pi}s${ids.length}`
      segments.push({ id, text: current.trim() })
      ids.push(id)
      current = ''
    }
    for (const s of sentences(piece).flatMap(splitLong)) {
      if (current && current.length + 1 + s.length > MAX_SEGMENT_CHARS) flush()
      current = current ? `${current} ${s}` : s
    }
    flush()
    layout.push(ids)
  })
  return {
    segments,
    join: (translated, targetCode) => {
      const sep = NO_SPACE.has(targetCode.split('-')[0]) ? '' : ' '
      return layout
        .map((item) =>
          typeof item === 'string' ? item : item.map((id) => (translated.get(id) ?? '').trim()).filter(Boolean).join(sep),
        )
        .join('')
        .trim()
    },
  }
}
