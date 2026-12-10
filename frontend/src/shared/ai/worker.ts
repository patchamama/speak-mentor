// Runs models off the main thread. WebGPU when available, otherwise CPU (WASM).
import { pipeline } from '@huggingface/transformers'
import type { AiRequest, AiResponse, Device } from './protocol'

type Pipe = ((input: unknown, options: object) => Promise<unknown>) & { dispose: () => Promise<void> }

const scope = self as unknown as {
  onmessage: (event: MessageEvent<{ id: number; request: AiRequest }>) => void
  postMessage: (message: AiResponse) => void
}

// Only one model stays in memory.
let loaded: { key: string; pipe: Pipe } | null = null

function dtypeFor({ task, model }: AiRequest, device: Device) {
  if (task === 'transcribe') {
    return device === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8'
  }
  // Gemma ships no usable 8-bit weights.
  return device === 'webgpu' || /gemma/i.test(model) ? 'q4' : 'q8'
}

async function load(id: number, request: AiRequest): Promise<Pipe> {
  const key = `${request.task}:${request.model}`
  if (loaded?.key === key) return loaded.pipe
  await loaded?.pipe.dispose()
  loaded = null

  const task = request.task === 'transcribe' ? 'automatic-speech-recognition' : 'text-generation'
  const create = (device: Device) =>
    pipeline(task, request.model, {
      device,
      dtype: dtypeFor(request, device) as never,
      progress_callback: (info: { status: string; progress?: number }) => {
        if (info.status === 'progress') {
          scope.postMessage({ id, type: 'progress', percent: Math.round(info.progress ?? 0) })
        }
      },
    }) as unknown as Promise<Pipe>

  const hasGpu = 'gpu' in navigator
  const pipe = hasGpu ? await create('webgpu').catch(() => create('wasm')) : await create('wasm')
  loaded = { key, pipe }
  return pipe
}

async function run(id: number, request: AiRequest): Promise<string> {
  const pipe = await load(id, request)
  if (request.task === 'transcribe') {
    const output = (await pipe(request.audio, {
      language: request.language,
      task: 'transcribe',
      chunk_length_s: 30,
      stride_length_s: 5,
    })) as { text: string }
    return output.text
  }
  const output = (await pipe(request.messages, {
    max_new_tokens: request.maxNewTokens,
    do_sample: false,
  })) as { generated_text: { content: string }[] }[]
  return output[0].generated_text.slice(-1)[0]?.content ?? ''
}

scope.onmessage = ({ data: { id, request } }) => {
  run(id, request).then(
    (text) => scope.postMessage({ id, type: 'result', text }),
    (error: unknown) =>
      scope.postMessage({ id, type: 'error', message: error instanceof Error ? error.message : String(error) }),
  )
}
