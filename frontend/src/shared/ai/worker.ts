// Runs models off the main thread. WebGPU when available, otherwise CPU (WASM).
import { env, pipeline } from '@huggingface/transformers'
// Resolved from the copy the library depends on, so the versions always match.
import asyncifyMjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url'
import asyncifyWasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url'
import plainMjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url'
import plainWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import type { AiJob, AiRequest, AiResponse, Device } from './protocol'

type Pipe = ((input: unknown, options: object) => Promise<unknown>) & { dispose: () => Promise<void> }

const scope = self as unknown as {
  onmessage: (event: MessageEvent<AiJob>) => void
  postMessage: (message: AiResponse) => void
}

// The library points at a CDN by default: serve the same build from this site instead.
const wasm = env.backends.onnx.wasm
if (wasm) {
  const chosen = (wasm.wasmPaths as { mjs?: string } | undefined)?.mjs
  // Old Safari gets the plain build, as the library intends.
  wasm.wasmPaths =
    chosen && !chosen.includes('asyncify')
      ? { mjs: plainMjs, wasm: plainWasm }
      : { mjs: asyncifyMjs, wasm: asyncifyWasm }
}

// Only one model stays in memory.
let loaded: { key: string; pipe: Pipe } | null = null

const PIPELINE_TASK = {
  transcribe: 'automatic-speech-recognition',
  generate: 'text-generation',
  translate: 'translation',
} as const

function dtypeFor({ task, model }: AiRequest, device: Device) {
  if (task === 'translate') return 'q8'
  if (task === 'transcribe') {
    return device === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8'
  }
  // Gemma ships no usable 8-bit weights.
  return device === 'webgpu' || /gemma/i.test(model) ? 'q4' : 'q8'
}

class GpuFailedError extends Error {}

// `navigator.gpu` can exist without a usable adapter (blocked GPU, virtual machine).
async function pickDevice(forceCpu: boolean): Promise<Device> {
  const { gpu } = navigator as { gpu?: { requestAdapter: () => Promise<unknown> } }
  if (forceCpu || !gpu) return 'wasm'
  return (await gpu.requestAdapter().catch(() => null)) ? 'webgpu' : 'wasm'
}

async function load({ id, request, forceCpu }: AiJob): Promise<Pipe> {
  const key = `${request.task}:${request.model}`
  if (loaded?.key === key) return loaded.pipe
  await loaded?.pipe.dispose()
  loaded = null

  const task = PIPELINE_TASK[request.task]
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

  // OPUS-MT is small and its 8-bit weights are meant for the CPU.
  const device = await pickDevice(forceCpu || request.task === 'translate')
  // After a failed GPU session the library cannot create another one, so the client starts a new worker.
  const pipe = await create(device).catch((error: unknown) => {
    throw device === 'webgpu' ? new GpuFailedError() : error
  })
  loaded = { key, pipe }
  return pipe
}

async function run(job: AiJob): Promise<string> {
  const { request } = job
  const pipe = await load(job)
  if (request.task === 'transcribe') {
    const output = (await pipe(request.audio, {
      language: request.language,
      task: 'transcribe',
      chunk_length_s: 30,
      stride_length_s: 5,
    })) as { text: string }
    return output.text
  }
  if (request.task === 'translate') {
    const output = (await pipe(request.text, {})) as { translation_text: string }[]
    return output[0].translation_text
  }
  const output = (await pipe(request.messages, {
    max_new_tokens: request.maxNewTokens,
    do_sample: false,
  })) as { generated_text: { content: string }[] }[]
  return output[0].generated_text.slice(-1)[0]?.content ?? ''
}

// One job at a time: loading a model disposes the previous one.
let queue: Promise<unknown> = Promise.resolve()

scope.onmessage = ({ data: job }) => {
  const { id } = job
  queue = queue.then(() =>
    run(job).then(
      (text) => scope.postMessage({ id, type: 'result', text }),
      (error: unknown) =>
        scope.postMessage(
          error instanceof GpuFailedError
            ? { id, type: 'gpu-failed' }
            : { id, type: 'error', message: error instanceof Error ? error.message : String(error) },
        ),
    ),
  )
}
