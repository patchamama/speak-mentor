// OPUS-MT (Helsinki-NLP) running in the browser. A plain translation model: it takes no prompt.
import { toast } from 'sonner'
import { t } from '@/i18n'
import { runAi } from '@/shared/ai/client'
import type { TranslationResponse } from '@/shared/ollama/schemas'
import type { CEFRLevel, Lang } from '@/shared/types'

export const opusModel = (source: Lang, target: Lang) => `Xenova/opus-mt-${source}-${target}`

const TOAST_ID = 'opus-model-download'
const BLOCK_PREFIX = /^(\s*(?:#{1,6}\s+|[-*•]\s+|\d{1,3}[.)]\s+|>\s*)?)(.*)$/
// Not after ordinals ("3.") or common abbreviations ("z. B.", "Dr.").
const SENTENCE_BREAK = /(?<=[.!?…]["'»“”)]?)(?<!\d\.)(?<!\b(?:z|B|d|h|u|a|Dr|Sr|Sra|bzw|ca|Nr)\.)\s+(?=["'„«\u00BF\u00A1(]*\p{Lu})/u

export function splitSentences(text: string): string[] {
  return text.split(SENTENCE_BREAK).filter((s) => s.trim())
}

export async function translateWithOpus(
  text: string,
  sourceLang: Lang,
  targetLang: Lang,
  level: CEFRLevel,
): Promise<TranslationResponse> {
  const model = opusModel(sourceLang, targetLang)
  const translate = (sentence: string) =>
    runAi({ task: 'translate', model, text: sentence }, (percent) => {
      if (percent < 100) toast.loading(t('descargando modelo {percent}%', { percent }), { id: TOAST_ID })
      else toast.dismiss(TOAST_ID)
    })

  const lines: string[] = []
  let inCode = false
  try {
    // The model works best one sentence at a time; the Markdown structure is rebuilt around it.
    for (const line of text.split('\n')) {
      const fence = line.trim().startsWith('```')
      if (fence || inCode || !line.trim()) {
        if (fence) inCode = !inCode
        lines.push(line)
        continue
      }
      const [, prefix, body] = line.match(BLOCK_PREFIX) as RegExpMatchArray
      const translated: string[] = []
      for (const sentence of splitSentences(body)) translated.push((await translate(sentence)).trim())
      lines.push(prefix + translated.join(' '))
    }
  } finally {
    toast.dismiss(TOAST_ID)
  }

  return {
    source_lang: sourceLang,
    target_lang: targetLang,
    level,
    translation: lines.join('\n'),
    alternatives: [],
    vocabulary_notes: [],
    grammar_notes: [],
    level_adaptation_notes: t('Traducido con OPUS-MT: sin adaptación al nivel ni notas.'),
  }
}
