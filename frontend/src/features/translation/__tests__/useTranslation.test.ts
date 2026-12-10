import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { runAi } from '@/shared/ai/client'
import { translateText, OllamaParseError } from '@/shared/ollama/client'
import { useSettingsStore } from '@/stores/settingsStore'
import { useTranslation } from '../hooks/useTranslation'

vi.mock('@/shared/ai/client', () => ({ runAi: vi.fn() }))
vi.mock('@/shared/ollama/client', async (original) => ({
  ...(await original<typeof import('@/shared/ollama/client')>()),
  translateText: vi.fn(),
}))

const options = { joinLines: true, simplify: false, customize: false, instructions: '' }

async function translate() {
  const { result } = renderHook(() => useTranslation())
  await act(() => result.current.translate('Hallo.', 'de', 'es', 'B1'))
  return result
}

describe('useTranslation engines', () => {
  beforeEach(() => {
    vi.mocked(runAi).mockReset().mockResolvedValue('Hola.')
    vi.mocked(translateText).mockReset()
    useSettingsStore.setState({ activeProvider: 'ollama', translationOptions: { ...options, engine: 'llm' } })
  })

  it('uses OPUS-MT without calling the LLM when chosen', async () => {
    useSettingsStore.setState({ translationOptions: { ...options, engine: 'opus' } })
    const result = await translate()
    expect(result.current.result?.translation).toBe('Hola.')
    expect(translateText).not.toHaveBeenCalled()
  })

  it('falls back to OPUS-MT when the LLM cannot be reached', async () => {
    vi.mocked(translateText).mockRejectedValue(new TypeError('Failed to fetch'))
    const result = await translate()
    expect(result.current.result?.translation).toBe('Hola.')
  })

  it('falls back to OPUS-MT when no LLM is configured', async () => {
    useSettingsStore.setState({ activeProvider: 'openai', remoteProviders: {} })
    const result = await translate()
    expect(result.current.result?.translation).toBe('Hola.')
  })

  it('keeps the error of a model that answers badly', async () => {
    vi.mocked(translateText).mockRejectedValue(new OllamaParseError('nope', {} as never))
    const result = await translate()
    expect(result.current.rawError).toBe('nope')
    expect(runAi).not.toHaveBeenCalled()
  })
})
