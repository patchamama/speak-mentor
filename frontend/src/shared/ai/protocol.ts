export type Device = 'webgpu' | 'wasm'

export type AiRequest =
  | { task: 'translate'; model: string; text: string }
  | { task: 'transcribe'; model: string; audio: Float32Array; language: string }
  | { task: 'generate'; model: string; messages: { role: string; content: string }[]; maxNewTokens: number }

export interface AiJob {
  id: number
  request: AiRequest
  forceCpu: boolean
}

export type AiResponse =
  | { id: number; type: 'progress'; percent: number }
  | { id: number; type: 'result'; text: string }
  | { id: number; type: 'error'; message: string }
  | { id: number; type: 'gpu-failed' }
