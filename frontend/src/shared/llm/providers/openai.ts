import ky, { HTTPError } from 'ky'
import type { BuiltPrompt } from '@/shared/ollama/promptBuilder'
import { enqueue } from '../queue'
import type { CompatibleProviderConfig, LLMModel, LLMProvider, OpenAIProviderConfig } from '../types'
import { extractJsonObject } from './json'

const OPENAI_DEFAULT_BASE_URL = 'https://api.openai.com/v1'

interface ChatResponse {
  choices: Array<{ message: { content: string | null } }>
}

export class OpenAIProvider implements LLMProvider {
  readonly id: 'openai' | 'compatible'
  private readonly base: string

  constructor(
    private readonly config: OpenAIProviderConfig | CompatibleProviderConfig,
    private readonly apiKey?: string,
  ) {
    this.id = config.provider
    this.base = (config.baseUrl ?? OPENAI_DEFAULT_BASE_URL).replace(/\/+$/, '')
  }

  chat(prompt: BuiltPrompt): Promise<string> {
    return enqueue(() => this._chat(prompt))
  }

  private async _chat(prompt: BuiltPrompt): Promise<string> {
    const send = (sampling: boolean, jsonMode: boolean) =>
      ky
        .post(`${this.base}/chat/completions`, {
          headers: this._headers(),
          json: {
            model: this.config.model,
            ...(jsonMode && { response_format: { type: 'json_object' } }),
            messages: [
              // json_object mode requires the word "JSON" in the messages.
              { role: 'system', content: `${prompt.system}\n\nReturn a single JSON object.` },
              { role: 'user', content: prompt.user },
            ],
            ...(sampling && { temperature: prompt.options.temperature, top_p: prompt.options.top_p }),
          },
          timeout: prompt.timeout,
        })
        .json<ChatResponse>()

    let response: ChatResponse
    try {
      response = await send(true, true)
    } catch (err) {
      if (!(err instanceof HTTPError) || err.response.status !== 400) throw err
      const detail = await err.response.clone().text()
      // Reasoning models reject sampling parameters; some local servers reject JSON mode.
      const dropSampling = /temperature|top_p/.test(detail)
      const dropJsonMode = /response_format|json_object/.test(detail)
      if (!dropSampling && !dropJsonMode) throw err
      response = await send(!dropSampling, !dropJsonMode)
    }
    const content = response.choices[0]?.message.content ?? ''
    return this.id === 'compatible' ? extractJsonObject(content) : content
  }

  async listModels(): Promise<LLMModel[]> {
    const { data } = await ky
      .get(`${this.base}/models`, { headers: this._headers() })
      .json<{ data: Array<{ id: string }> }>()
    const chatModels = this.id === 'openai' ? data.filter((m) => /^(gpt-|o\d)/.test(m.id)) : data
    return chatModels.map((m) => ({ name: m.id }))
  }

  private _headers(): Record<string, string> {
    return this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}
  }
}
