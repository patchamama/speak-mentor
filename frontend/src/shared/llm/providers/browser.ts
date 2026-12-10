import { toast } from 'sonner'
import { t } from '@/i18n'
import { runAi } from '@/shared/ai/client'
import { chunkForSpeech } from '@/shared/speech/speech'
import type { BuiltPrompt } from '@/shared/ollama/promptBuilder'
import { enqueue } from '../queue'
import type { BrowserProviderConfig, LLMModel, LLMProvider } from '../types'
import { extractJsonObject } from './json'

export const BROWSER_LLM_MODELS = [
  { id: 'onnx-community/gemma-3-1b-it-ONNX', label: 'Gemma 3 1B (~0.9 GB)' },
  { id: 'onnx-community/Qwen2.5-0.5B-Instruct', label: 'Qwen 2.5 0.5B (~0.5-0.8 GB)' },
  { id: 'onnx-community/Qwen2.5-1.5B-Instruct', label: 'Qwen 2.5 1.5B (~1.6-1.8 GB)' },
]

const MAX_NEW_TOKENS = 2048
// Keeps each answer well below the output limit.
const PART_LIMIT = 1500
const TOAST_ID = 'browser-model-download'

function splitIntoParts(text: string): string[] {
  const parts: string[] = []
  const paragraphs = text
    .split(/\n{2,}/)
    .flatMap((p) => (p.length > PART_LIMIT ? chunkForSpeech(p, PART_LIMIT) : [p]))
  for (const paragraph of paragraphs) {
    const last = parts[parts.length - 1]
    if (last && last.length + paragraph.length + 2 <= PART_LIMIT) parts[parts.length - 1] = `${last}\n\n${paragraph}`
    else parts.push(paragraph)
  }
  return parts
}

export function generateInBrowser(model: string, system: string, user: string, maxNewTokens = MAX_NEW_TOKENS) {
  return runAi(
    {
      task: 'generate',
      model,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      maxNewTokens,
    },
    (percent) => {
      if (percent < 100) toast.loading(t('descargando modelo {percent}%', { percent }), { id: TOAST_ID })
      else toast.dismiss(TOAST_ID)
    },
  ).finally(() => toast.dismiss(TOAST_ID))
}

export class BrowserProvider implements LLMProvider {
  readonly id = 'browser' as const

  constructor(private readonly config: BrowserProviderConfig) {}

  chat(prompt: BuiltPrompt): Promise<string> {
    return enqueue(async () => {
      const { plain } = prompt
      // Small models translate far better without the JSON schema, so the envelope is built here.
      if (plain) {
        const translations: string[] = []
        for (const part of splitIntoParts(plain.text)) {
          const translation = await generateInBrowser(this.config.model, plain.system, `${plain.instruction}\n\n${part}`)
          translations.push(translation.trim())
        }
        return JSON.stringify({ ...plain.envelope, translation: translations.join('\n\n') })
      }
      const text = await generateInBrowser(this.config.model, `${prompt.system}\n\nReturn a single JSON object.`, prompt.user)
      return extractJsonObject(text)
    })
  }

  async listModels(): Promise<LLMModel[]> {
    return BROWSER_LLM_MODELS.map((m) => ({ name: m.id }))
  }
}
