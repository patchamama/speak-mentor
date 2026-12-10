const BLOCK_START = /^\s*([-*•–]\s|\d{1,3}[.)]\s|#{1,6}\s|>|\|)/
const HEADING_OR_TABLE = /^\s*(#{1,6}\s|\|)/
const LIST_ITEM = /^\s*([-*•–]|\d{1,3}[.)])\s/
const SENTENCE_END = /[.!?…:]["'»«“”)\]]*$/
const HYPHENATED = /\p{L}-$/u
const SUSPENDED = /^(und|oder|sowie|bzw|y|o)\b/
const TITLE_MAX_LENGTH = 50

const startsUppercase = (line: string) => /^["'«»„\u00BF\u00A1(]*\p{Lu}/u.test(line)

/** Joins hard-wrapped lines so each paragraph is translated as a whole. */
export function reflowText(text: string): string {
  let output = ''
  let current = ''
  let currentIsSingleLine = true
  let blank = false
  let separator = ''
  let inFence = false

  const flush = (nextSeparator: string) => {
    if (current) {
      output += separator + current
      separator = nextSeparator
    }
    current = ''
  }

  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()

    if (inFence || line.startsWith('```')) {
      if (!inFence) flush(blank ? '\n\n' : '\n')
      output += (inFence ? '\n' : separator) + raw
      if (line.startsWith('```')) inFence = !inFence
      separator = '\n'
      blank = false
      continue
    }

    if (!line) {
      blank = true
      continue
    }

    const isTitle = currentIsSingleLine && current.length <= TITLE_MAX_LENGTH && startsUppercase(line) && !current.endsWith(',')
    const breaks =
      BLOCK_START.test(line) ||
      HEADING_OR_TABLE.test(current) ||
      (blank && (SENTENCE_END.test(current) || isTitle || (LIST_ITEM.test(current) && startsUppercase(line))))

    if (!current || breaks) {
      flush(blank ? '\n\n' : '\n')
      current = line
      currentIsSingleLine = true
    } else {
      if (HYPHENATED.test(current) && /^\p{Ll}/u.test(line) && !SUSPENDED.test(line)) {
        current = current.slice(0, -1) + line
      } else {
        current = `${current} ${line}`
      }
      currentIsSingleLine = false
    }
    blank = false
  }

  flush('')
  return output
}
