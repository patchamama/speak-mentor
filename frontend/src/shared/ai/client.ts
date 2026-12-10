import type { AiRequest, AiResponse } from './protocol'

interface Pending {
  request: AiRequest
  resolve: (text: string) => void
  reject: (error: Error) => void
  onProgress?: (percent: number) => void
}

let worker: Worker | null = null
let forceCpu = false
let nextId = 0
const pending = new Map<number, Pending>()

function discardWorker() {
  worker?.terminate()
  worker = null
}

function send(id: number, request: AiRequest) {
  getWorker().postMessage({ id, request, forceCpu })
}

function getWorker(): Worker {
  if (worker) return worker
  const created = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  created.onmessage = ({ data }: MessageEvent<AiResponse>) => {
    // Messages from a discarded worker are stale.
    if (created !== worker) return
    const job = pending.get(data.id)
    if (!job) return
    if (data.type === 'progress') return job.onProgress?.(data.percent)
    if (data.type === 'gpu-failed') {
      forceCpu = true
      discardWorker()
      pending.forEach((waiting, id) => send(id, waiting.request))
      return
    }
    pending.delete(data.id)
    if (data.type === 'result') job.resolve(data.text)
    else job.reject(new Error(data.message))
  }
  created.onerror = (event) => {
    pending.forEach((job) => job.reject(new Error(event.message)))
    pending.clear()
    discardWorker()
  }
  worker = created
  return created
}

export function runAi(request: AiRequest, onProgress?: (percent: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const id = ++nextId
    pending.set(id, { request, resolve, reject, onProgress })
    send(id, request)
  })
}
