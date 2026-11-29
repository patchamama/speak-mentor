export interface Range {
  start: number
  end: number
}

export interface Alignment {
  /** Parts of the corrected text that replace the given part of the learner's text. */
  regionFor: (source: Range) => Range[]
  /** True when that part of the learner's text was modified. */
  sourceChanged: (source: Range) => boolean
  /** True when that part of the corrected text is new. */
  isChanged: (corrected: Range) => boolean
}

interface Token extends Range {
  value: string
}

/** Run of tokens that differ: source [i, iEnd) became corrected [j, jEnd). */
interface Hunk {
  i: number
  iEnd: number
  j: number
  jEnd: number
}

const tokenize = (text: string): Token[] =>
  Array.from(text.matchAll(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu), (m) => ({
    value: m[0],
    start: m.index,
    end: m.index + m[0].length,
  }))

/** Word diff (longest common subsequence). Inputs are capped at 2000 characters by the form. */
function diff(a: Token[], b: Token[]) {
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] =
        a[i].value === b[j].value ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
    }
  }
  /** For every source token, the corrected tokens that stand in its place. */
  const targets: number[][] = a.map(() => [])
  const hunks: Hunk[] = []
  let i = 0
  let j = 0
  let open: Hunk | null = null
  const close = () => {
    if (!open) return
    const hunk: Hunk = { ...open, iEnd: i, jEnd: j }
    const size = hunk.iEnd - hunk.i
    const oneToOne = size === hunk.jEnd - hunk.j
    for (let k = 0; k < size; k++) {
      targets[hunk.i + k] = oneToOne
        ? [hunk.j + k]
        : Array.from({ length: hunk.jEnd - hunk.j }, (_, n) => hunk.j + n)
    }
    hunks.push(hunk)
    open = null
  }
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i].value === b[j].value) {
      close()
      targets[i++] = [j++]
      continue
    }
    open ??= { i, iEnd: i, j, jEnd: j }
    if (j >= b.length || (i < a.length && lcs[i + 1][j] >= lcs[i][j + 1])) i++
    else j++
  }
  close()
  return { targets, hunks }
}

export function alignTexts(sourceText: string, correctedText: string): Alignment {
  const a = tokenize(sourceText)
  const b = tokenize(correctedText)
  const { targets, hunks } = diff(a, b)
  const changed = new Set(hunks.flatMap((h) => b.slice(h.j, h.jEnd).map((_, n) => h.j + n)))

  const indexesIn = (tokens: Token[], range: Range) =>
    tokens.flatMap((t, n) => (t.start < range.end && range.start < t.end ? [n] : []))

  /** Pure insertions inside or right next to source tokens [first, last]. */
  const insertionsAround = (first: number, last: number) =>
    hunks.filter((h) => h.i === h.iEnd && h.i >= first && h.i <= last + 1)

  const sourceChanged = (source: Range) => {
    const ids = indexesIn(a, source)
    if (!ids.length) return false
    return (
      hunks.some((h) => ids.some((n) => n >= h.i && n < h.iEnd)) ||
      insertionsAround(ids[0], ids[ids.length - 1]).length > 0
    )
  }

  /** Consecutive tokens become one range. */
  const toRanges = (ids: number[]) => {
    const ranges: Range[] = []
    ids.forEach((n, k) => {
      if (k > 0 && ids[k - 1] === n - 1) ranges[ranges.length - 1].end = b[n].end
      else ranges.push({ start: b[n].start, end: b[n].end })
    })
    return ranges
  }

  const regionFor = (source: Range) => {
    const ids = indexesIn(a, source)
    if (!ids.length) return []
    const first = ids[0]
    const last = ids[ids.length - 1]
    const aligned = ids.flatMap((n) => targets[n])
    let picked = aligned.filter((n) => changed.has(n))
    if (!picked.length) {
      picked = insertionsAround(first, last).flatMap((h) => b.slice(h.j, h.jEnd).map((_, n) => h.j + n))
    }
    if (!picked.length) picked = aligned
    // Everything was deleted: point at the word next to the gap.
    if (!picked.length) picked = targets[first - 1]?.slice(-1) ?? targets[last + 1]?.slice(0, 1) ?? []
    return toRanges([...new Set(picked)].sort((x, y) => x - y))
  }

  return {
    regionFor,
    sourceChanged,
    isChanged: (range) => indexesIn(b, range).some((n) => changed.has(n)),
  }
}
