import type { CorrectionResponse } from '@/shared/ollama/schemas'
import { alignTexts, type Alignment, type Range } from './textAlignment'

type Errors = CorrectionResponse['errors']

export interface Segment {
  text: string
  errorIdx: number | null
}

interface Span extends Range {
  idx: number
}

const LETTER = /[\p{L}\p{N}]/u
const QUOTES = /^["'«»„“”‚‘’]+|["'«»„“”‚‘’]+$/g
const ELLIPSIS = /…|\.{3}/

/** True when the match does not start or end in the middle of a word. */
function isWholeWord(text: string, { start, end }: Range): boolean {
  const cut = (inside: string, outside: string | undefined) =>
    LETTER.test(inside) && outside !== undefined && LETTER.test(outside)
  return !cut(text[start], text[start - 1]) && !cut(text[end - 1], text[end])
}

const overlaps = (a: Range, b: Range) => a.start < b.end && b.start < a.end

/** Unclaimed occurrences of `needle`; ignores capitalisation only when there is no exact one. */
function occurrences(text: string, needle: string, claimed: Range[]): Range[] {
  const search = (haystack: string, wanted: string) => {
    const found: Range[] = []
    for (let pos = haystack.indexOf(wanted); pos !== -1; pos = haystack.indexOf(wanted, pos + 1)) {
      const range = { start: pos, end: pos + wanted.length }
      if (!claimed.some((c) => overlaps(c, range))) found.push(range)
    }
    return found
  }
  const exact = search(text, needle)
  return exact.length ? exact : search(text.toLowerCase(), needle.toLowerCase())
}

/** Preferred occurrences first, then whole words ("der" must not match inside "oder"), then leftmost. */
function pick(text: string, found: Range[], preferred?: (range: Range) => boolean): Range | undefined {
  const words = found.filter((r) => isWholeWord(text, r))
  const pool = words.length ? words : found
  return (preferred && pool.find(preferred)) ?? pool[0]
}

/** Locates each error's `original` in the learner's text. */
function locateOriginals(text: string, errors: Errors, preferred?: (range: Range) => boolean): Span[] {
  const spans: Span[] = []
  errors.forEach((err, idx) => {
    const needle = err.original?.trim()
    if (!needle) return
    const range = pick(text, occurrences(text, needle, spans), preferred)
    if (range) spans.push({ ...range, idx })
  })
  return spans
}

/** Matches the model's `correction` inside the changed region. Every part of "a … b" must be found. */
function quotedMatches(
  text: string,
  correction: string,
  region: Range[],
  alignment: Alignment | null,
  claimed: Range[],
): Range[] | null {
  const parts = correction
    .split(ELLIPSIS)
    .map((part) => part.trim().replace(QUOTES, '').trim())
    .filter(Boolean)
  const inRegion = (range: Range) => region.some((r) => overlaps(r, range))
  const matches: Range[] = []
  for (const part of parts) {
    const found = occurrences(text, part, [...claimed, ...matches])
    const match = pick(text, found, (r) => inRegion(r) || (parts.length > 1 && !!alignment?.isChanged(r)))
    if (!match) return null
    matches.push(match)
  }
  // A match away from what actually changed is a different occurrence of the same words.
  return matches.length && (!region.length || matches.some(inRegion)) ? matches : null
}

/** Locates each correction in the corrected text, using what changed when the quote is not enough. */
function locateCorrections(text: string, errors: Errors, sourceText?: string): Span[] {
  const alignment = sourceText ? alignTexts(sourceText, text) : null
  const sources = new Map(
    alignment
      ? locateOriginals(sourceText!, errors, alignment.sourceChanged).map((s) => [s.idx, s])
      : [],
  )
  const spans: Span[] = []
  errors.forEach((err, idx) => {
    const source = sources.get(idx)
    const region = source ? alignment!.regionFor(source) : []
    const ranges =
      quotedMatches(text, err.correction ?? '', region, alignment, spans) ??
      region.filter((range) => !spans.some((s) => overlaps(s, range)))
    spans.push(...ranges.map((range) => ({ ...range, idx })))
  })
  return spans
}

export function buildSegments(
  text: string,
  errors: Errors,
  field: 'original' | 'correction',
  sourceText?: string,
): Segment[] {
  const spans =
    field === 'original' ? locateOriginals(text, errors) : locateCorrections(text, errors, sourceText)
  spans.sort((a, b) => a.start - b.start)

  const segments: Segment[] = []
  let cursor = 0
  for (const span of spans) {
    if (span.start > cursor) segments.push({ text: text.slice(cursor, span.start), errorIdx: null })
    segments.push({ text: text.slice(span.start, span.end), errorIdx: span.idx })
    cursor = span.end
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), errorIdx: null })
  return segments
}
