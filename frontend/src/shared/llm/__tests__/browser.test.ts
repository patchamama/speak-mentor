import { describe, it, expect, vi, beforeEach } from 'vitest'
import { buildPrompt } from '@/shared/ollama/promptBuilder'
import { translateText } from '@/shared/ollama/client'
import { runAi } from '@/shared/ai/client'
import { useSettingsStore } from '@/stores/settingsStore'
import { buildProvider } from '../registry'

vi.mock('@/shared/ai/client', () => ({ runAi: vi.fn() }))

const config = { provider: 'browser', model: 'onnx-community/gemma-3-1b-it-ONNX' } as const

describe('in-browser provider', () => {
  beforeEach(() => {
    vi.mocked(runAi).mockReset()
  })

  it('translates with a plain prompt and builds the response itself', async () => {
    vi.mocked(runAi).mockResolvedValue('## Hola\n\nQué tal')
    const prompt = buildPrompt({ mode: 'translation', text: 'Hallo', sourceLang: 'de', targetLang: 'es', level: 'A2', simplify: true })
    const response = await translateText(buildProvider(config), prompt)
    expect(response).toMatchObject({ source_lang: 'de', target_lang: 'es', level: 'A2', translation: '## Hola\n\nQué tal' })
    const request = vi.mocked(runAi).mock.calls[0][0]
    if (request.task !== 'generate') throw new Error('expected generate')
    expect(request.messages[0].content).toContain('SIMPLIFY')
    expect(request.messages[0].content).not.toContain('JSON')
    expect(request.messages[1].content).toMatch(/Output only the translation\.\n\nHallo$/)
  })

  it('extracts the JSON object for the other modes', async () => {
    vi.mocked(runAi).mockResolvedValue('Sure: {"a":1}')
    const prompt = { system: 's', user: 'u', format: 'json' as const, timeout: 1, options: { temperature: 0, top_p: 1, num_ctx: 1 } }
    await expect(buildProvider(config).chat(prompt)).resolves.toBe('{"a":1}')
  })

  it('selecting a browser model activates it and remembers it', () => {
    useSettingsStore.setState({ browserModels: [], activeProvider: 'ollama' })
    useSettingsStore.getState().selectBrowserModel(config.model)
    useSettingsStore.getState().selectBrowserModel(config.model)
    const state = useSettingsStore.getState()
    expect(state.activeProvider).toBe('browser')
    expect(state.browserModel).toBe(config.model)
    expect(state.browserModels).toEqual([config.model])
  })
})

describe('long texts in the browser', () => {
  it('are translated in parts so nothing is cut off', async () => {
    vi.mocked(runAi).mockReset()
    vi.mocked(runAi).mockResolvedValueOnce('uno').mockResolvedValueOnce('dos')
    const text = `${'a'.repeat(1000)}.\n\n${'b'.repeat(1000)}.`
    const prompt = buildPrompt({ mode: 'translation', text, sourceLang: 'de', targetLang: 'es', level: 'B1' })
    const response = await translateText(buildProvider(config), prompt)
    expect(response.translation).toBe('uno\n\ndos')
    expect(runAi).toHaveBeenCalledTimes(2)
  })
})
