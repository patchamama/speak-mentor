import type { AiRequest, AiResponse } from './protocol'

interface Pending {
  resolve: (text: string) => void
  reject: (error: Error) => void
  onProgress?: (percent: number) => void
}

let worker: Worker | null = null
let nextId = 0
const pending = new Map<number, Pending>()

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }: MessageEvent<AiResponse>) => {
    const job = pending.get(data.id)
    if (!job) return
    if (data.type === 'progress') return job.onProgress?.(data.percent)
    pending.delete(data.id)
    if (data.type === 'result') job.resolve(data.text)
    else job.reject(new Error(data.message))
  }
  worker.onerror = (event) => {
    pending.forEach((job) => job.reject(new Error(event.message)))
    pending.clear()
    worker?.terminate()
    worker = null
  }
  return worker
}

export function runAi(request: AiRequest, onProgress?: (percent: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const id = ++nextId
    pending.set(id, { resolve, reject, onProgress })
    getWorker().postMessage({ id, request })
  })
}
