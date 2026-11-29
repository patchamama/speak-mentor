import { cn } from '@/lib/utils'
import type { CorrectionResponse } from '@/shared/ollama/schemas'

const ERROR_COLORS: Record<string, string> = {
  gender: 'bg-blue-100 border-b-2 border-blue-400 text-blue-900',
  case: 'bg-red-100 border-b-2 border-red-400 text-red-900',
  declension: 'bg-orange-100 border-b-2 border-orange-400 text-orange-900',
  conjugation: 'bg-yellow-100 border-b-2 border-yellow-400 text-yellow-900',
  preposition: 'bg-pink-100 border-b-2 border-pink-400 text-pink-900',
  word_order: 'bg-purple-100 border-b-2 border-purple-400 text-purple-900',
  spelling: 'bg-rose-100 border-b-2 border-rose-400 text-rose-900',
  punctuation: 'bg-gray-100 border-b-2 border-gray-400 text-gray-900',
  vocabulary: 'bg-teal-100 border-b-2 border-teal-400 text-teal-900',
  style: 'bg-indigo-100 border-b-2 border-indigo-400 text-indigo-900',
  agreement: 'bg-amber-100 border-b-2 border-amber-400 text-amber-900',
  tense: 'bg-lime-100 border-b-2 border-lime-400 text-lime-900',
  mood: 'bg-emerald-100 border-b-2 border-emerald-400 text-emerald-900',
  voice: 'bg-cyan-100 border-b-2 border-cyan-400 text-cyan-900',
  particle: 'bg-violet-100 border-b-2 border-violet-400 text-violet-900',
}

export const ERROR_COLORS_MAP = ERROR_COLORS

interface ErrorHighlightProps {
  text: string
  errors: CorrectionResponse['errors']
  activeErrorIdx: number | null
  onErrorClick: (idx: number) => void
  /** Which side of each error to locate: in the learner's text or in the corrected one. */
  field?: 'original' | 'correction'
}

interface Segment {
  text: string
  errorIdx: number | null
}

const LETTER = /[\p{L}\p{N}]/u

/** True when the match does not start or end in the middle of a word. */
function isWholeWord(text: string, start: number, end: number): boolean {
  const cut = (inside: string, outside: string | undefined) =>
    LETTER.test(inside) && outside !== undefined && LETTER.test(outside)
  return !cut(text[start], text[start - 1]) && !cut(text[end - 1], text[end])
}

function buildSegments(
  text: string,
  errors: CorrectionResponse['errors'],
  field: 'original' | 'correction',
): Segment[] {
  type Span = { start: number; end: number; idx: number }
  const spans: Span[] = []
  const used = new Set<number>() // track already-claimed character positions

  errors.forEach((err, idx) => {
    const needle = err[field]?.trim()
    if (!needle) return

    // Leftmost free occurrence, preferring whole words ("der" must not match inside "oder").
    const free: number[] = []
    for (let pos = text.indexOf(needle); pos !== -1; pos = text.indexOf(needle, pos + 1)) {
      let overlaps = false
      for (let i = pos; i < pos + needle.length; i++) {
        if (used.has(i)) { overlaps = true; break }
      }
      if (!overlaps) free.push(pos)
    }
    const pos = free.find((p) => isWholeWord(text, p, p + needle.length)) ?? free[0]
    if (pos === undefined) return

    const end = pos + needle.length
    for (let i = pos; i < end; i++) used.add(i)
    spans.push({ start: pos, end, idx })
  })

  spans.sort((a, b) => a.start - b.start)

  const segments: Segment[] = []
  let cursor = 0

  for (const span of spans) {
    if (span.start > cursor) {
      segments.push({ text: text.slice(cursor, span.start), errorIdx: null })
    }
    segments.push({ text: text.slice(span.start, span.end), errorIdx: span.idx })
    cursor = span.end
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), errorIdx: null })
  }

  return segments
}

export function ErrorHighlight({ text, errors, activeErrorIdx, onErrorClick, field = 'original' }: ErrorHighlightProps) {
  const segments = buildSegments(text, errors, field)

  return (
    <p className="leading-relaxed whitespace-pre-wrap font-mono text-sm">
      {segments.map((seg, i) => {
        if (seg.errorIdx === null) return <span key={i}>{seg.text}</span>
        const err = errors[seg.errorIdx]
        const colorClass = ERROR_COLORS[err.type] ?? 'bg-gray-100 border-b-2 border-gray-400'
        const isActive = activeErrorIdx === seg.errorIdx
        return (
          <span
            key={i}
            className={cn(
              'cursor-pointer rounded-sm px-0.5 transition-all',
              colorClass,
              isActive && 'ring-2 ring-offset-1 ring-current'
            )}
            onClick={() => onErrorClick(seg.errorIdx!)}
            title={`${err.type}: ${field === 'original' ? err.correction : err.original}`}
          >
            {seg.text}
          </span>
        )
      })}
    </p>
  )
}
