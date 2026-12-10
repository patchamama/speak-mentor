import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { env, pipeline } from '@huggingface/transformers'

vi.mock('@huggingface/transformers', () => ({
  pipeline: vi.fn(),
  env: { backends: { onnx: { wasm: { wasmPaths: { mjs: 'https://cdn.example/a.asyncify.mjs', wasm: 'https://cdn.example/a.asyncify.wasm' } } } } },
}))

const posted: { id: number; type: string; text?: string }[] = []
const events: string[] = []

function fakePipe(task: string) {
  let disposed = false
  const run = async () => {
    await new Promise((resolve) => setTimeout(resolve, 5))
    if (disposed) throw new Error('Session already disposed')
    events.push(`ran ${task}`)
    return task === 'automatic-speech-recognition' ? { text: 'heard' } : [{ generated_text: [{ content: 'said' }] }]
  }
  return Object.assign(run, {
    dispose: async () => {
      disposed = true
      events.push(`disposed ${task}`)
    },
  })
}

const generate = { task: 'generate', model: 'llm', messages: [], maxNewTokens: 1 } as const
const transcribe = { task: 'transcribe', model: 'whisper', audio: new Float32Array(), language: 'german' } as const

async function loadWorker() {
  vi.resetModules()
  await import('../worker')
  return (data: object) => (self.onmessage as unknown as (event: { data: object }) => void)({ data })
}

describe('ai worker', () => {
  beforeEach(() => {
    posted.length = 0
    events.length = 0
    vi.stubGlobal('postMessage', (message: (typeof posted)[number]) => posted.push(message))
    vi.mocked(pipeline).mockReset()
    vi.mocked(pipeline).mockImplementation(async (task: string) => fakePipe(task) as never)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads the ONNX runtime from this site, not from a CDN', async () => {
    await loadWorker()
    const paths = env.backends.onnx.wasm!.wasmPaths as { mjs: string; wasm: string }
    expect(paths.mjs).toContain('ort-wasm-simd-threaded.asyncify')
    expect(paths.wasm).toContain('ort-wasm-simd-threaded.asyncify')
    expect(`${paths.mjs}${paths.wasm}`).not.toContain('https://')
  })

  it('finishes one job before loading the model of the next', async () => {
    const send = await loadWorker()
    send({ id: 1, request: generate })
    send({ id: 2, request: transcribe })
    await vi.waitFor(() => expect(posted).toHaveLength(2))
    expect(posted.map((m) => m.text)).toEqual(['said', 'heard'])
    expect(events).toEqual(['ran text-generation', 'disposed text-generation', 'ran automatic-speech-recognition'])
  })

  it('uses the CPU when there is no usable GPU adapter', async () => {
    vi.stubGlobal('navigator', { gpu: { requestAdapter: async () => null } })
    const send = await loadWorker()
    send({ id: 1, request: generate })
    await vi.waitFor(() => expect(posted).toHaveLength(1))
    expect(vi.mocked(pipeline).mock.calls[0][2]).toMatchObject({ device: 'wasm' })
  })

  it('asks for a fresh CPU worker when the GPU session fails', async () => {
    vi.stubGlobal('navigator', { gpu: { requestAdapter: async () => ({}) } })
    vi.mocked(pipeline).mockRejectedValue(new Error('no webgpu'))
    const send = await loadWorker()
    send({ id: 1, request: generate })
    await vi.waitFor(() => expect(posted).toEqual([{ id: 1, type: 'gpu-failed' }]))
    expect(pipeline).toHaveBeenCalledTimes(1)
  })
})
