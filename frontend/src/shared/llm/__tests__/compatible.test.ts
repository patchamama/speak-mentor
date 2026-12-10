import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { buildProvider } from '../registry'
import { useSettingsStore } from '@/stores/settingsStore'
import { unlockVault, sealSecret, listStoredSecrets } from '@/shared/crypto/vault'
import { useUnlockStore } from '@/stores/unlockStore'
import type { BuiltPrompt } from '@/shared/ollama/promptBuilder'

const prompt: BuiltPrompt = {
  system: 's', user: 'u', format: 'json', timeout: 5000,
  options: { temperature: 0.2, top_p: 0.9, num_ctx: 2048 },
}
const config = { provider: 'compatible', model: 'qwen', baseUrl: 'http://localhost:1234/v1/' } as const
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('OpenAI-compatible provider', () => {
  it('lists every model and sends no authorization without a key', async () => {
    const fetchMock = vi.fn(async (...args: Request[]) => (args.length ? reply({ data: [{ id: 'llama3' }, { id: 'qwen' }] }) : reply(null)))
    vi.stubGlobal('fetch', fetchMock)
    const models = await buildProvider(config).listModels()
    expect(models.map((m) => m.name)).toEqual(['llama3', 'qwen'])
    const request = fetchMock.mock.calls[0][0]
    expect(request.url).toBe('http://localhost:1234/v1/models')
    expect(request.headers.get('authorization')).toBeNull()
  })

  it('retries without response_format and extracts the JSON object', async () => {
    const bodies: Record<string, unknown>[] = []
    vi.stubGlobal('fetch', vi.fn(async (request: Request) => {
      const body = await request.json()
      bodies.push(body)
      if (body.response_format) return reply({ error: 'response_format is not supported' }, 400)
      return reply({ choices: [{ message: { content: '<think>x</think>Sure:\n```json\n{"a":1}\n```' } }] })
    }))
    await expect(buildProvider(config).chat(prompt)).resolves.toBe('{"a":1}')
    expect(bodies).toHaveLength(2)
  })
})

describe('connections', () => {
  const connection = { id: 'c1', name: 'LM Studio', baseUrl: 'http://localhost:1234/v1', models: ['a', 'b'], model: 'a' }

  beforeEach(() => {
    useSettingsStore.setState({ connections: [], activeConnectionId: null, activeProvider: 'ollama' })
    useUnlockStore.getState().lock()
  })

  it('selecting a model activates its connection', () => {
    useSettingsStore.getState().saveConnection(connection)
    useSettingsStore.getState().selectModel('c1', 'b')
    const state = useSettingsStore.getState()
    expect(state.activeProvider).toBe('compatible')
    expect(state.activeConnectionId).toBe('c1')
    expect(state.connections[0].model).toBe('b')
  })

  it('unlocks connection keys with the master password', async () => {
    await unlockVault('secret-password')
    const encryptedApiKey = await sealSecret('sk-local')
    useSettingsStore.getState().saveConnection({ ...connection, encryptedApiKey })
    useUnlockStore.getState().lock()
    expect(listStoredSecrets().map((s) => s.id)).toContain('connection:c1')
    await unlockVault('secret-password')
    expect(useUnlockStore.getState().connectionKeys.c1).toBe('sk-local')
  })
})

describe('stored connection keys', () => {
  it('are dropped when the connection moves to another server', () => {
    useSettingsStore.setState({ connections: [] })
    const encryptedApiKey = { v: 1, salt: '', iv: '', ct: '' } as const
    const connection = { id: 'c2', name: 'x', baseUrl: 'https://a.example/v1', models: ['m'], model: 'm', encryptedApiKey }
    useSettingsStore.getState().saveConnection(connection)
    useSettingsStore.getState().saveConnection({ ...connection, baseUrl: 'https://b.example/v1' })
    expect(useSettingsStore.getState().connections[0].encryptedApiKey).toBeUndefined()
  })
})
