import { describe, it, expect, vi } from 'vitest'
import { runAi } from '../client'

class FakeWorker {
  static all: FakeWorker[] = []
  sent: { id: number; forceCpu: boolean }[] = []
  terminated = false
  onmessage: (event: { data: object }) => void = () => {}
  constructor() {
    FakeWorker.all.push(this)
  }
  postMessage(message: { id: number; forceCpu: boolean }) {
    this.sent.push(message)
  }
  terminate() {
    this.terminated = true
  }
}

describe('ai client', () => {
  it('restarts on the CPU and resends pending jobs when the GPU fails', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const result = runAi({ task: 'generate', model: 'm', messages: [], maxNewTokens: 1 })
    const [first] = FakeWorker.all
    const { id } = first.sent[0]
    first.onmessage({ data: { id, type: 'gpu-failed' } })
    const second = FakeWorker.all[1]
    expect(first.terminated).toBe(true)
    expect(second.sent).toMatchObject([{ id, forceCpu: true }])
    second.onmessage({ data: { id, type: 'result', text: 'ok' } })
    await expect(result).resolves.toBe('ok')
    vi.unstubAllGlobals()
  })
})
