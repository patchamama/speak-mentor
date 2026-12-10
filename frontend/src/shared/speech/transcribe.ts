import ky from 'ky'
import { runAi } from '@/shared/ai/client'
import { t } from '@/i18n'
import type { Lang } from '@/shared/types'
import { useSettingsStore } from '@/stores/settingsStore'
import { useUnlockStore } from '@/stores/unlockStore'

export const BROWSER_WHISPER_MODELS = [
  { id: 'onnx-community/whisper-tiny', label: 'Whisper tiny (~40 MB)' },
  { id: 'onnx-community/whisper-base', label: 'Whisper base (~80 MB)' },
  { id: 'onnx-community/whisper-small', label: 'Whisper small (~250 MB)' },
]

const WHISPER_LANGUAGE: Record<Lang, string> = { de: 'german', es: 'spanish' }
const SAMPLE_RATE = 16_000
const BROWSER_PREFIX = 'browser:'
const CONNECTION_PREFIX = 'connection:'

/** Whisper expects mono 16 kHz samples. */
async function decodeAudio(audio: Blob): Promise<Float32Array> {
  const context = new AudioContext({ sampleRate: SAMPLE_RATE })
  try {
    const buffer = await context.decodeAudioData(await audio.arrayBuffer())
    const first = buffer.getChannelData(0)
    if (buffer.numberOfChannels === 1) return first
    const second = buffer.getChannelData(1)
    return first.map((sample, i) => (sample + second[i]) / 2)
  } finally {
    await context.close()
  }
}

async function transcribeWithServer(connectionId: string, audio: Blob, lang: Lang): Promise<string> {
  const connection = useSettingsStore.getState().connections.find((c) => c.id === connectionId)
  if (!connection?.sttModel) throw new Error(t('La conexión elegida ya no tiene modelo de transcripción.'))
  const apiKey = useUnlockStore.getState().connectionKeys[connection.id]
  if (connection.encryptedApiKey && !apiKey) throw new Error(t('Introduce primero la clave maestra.'))

  const body = new FormData()
  body.append('file', audio, audio instanceof File ? audio.name : 'recording.webm')
  body.append('model', connection.sttModel)
  body.append('language', lang)
  const { text } = await ky
    .post(`${connection.baseUrl.replace(/\/+$/, '')}/audio/transcriptions`, {
      headers: apiKey ? { authorization: `Bearer ${apiKey}` } : {},
      body,
      timeout: 600_000,
    })
    .json<{ text: string }>()
  return text.trim()
}

export async function transcribe(audio: Blob, lang: Lang, onProgress?: (percent: number) => void): Promise<string> {
  const engine = useSettingsStore.getState().transcriptionEngine
  if (engine.startsWith(CONNECTION_PREFIX)) {
    return transcribeWithServer(engine.slice(CONNECTION_PREFIX.length), audio, lang)
  }
  const samples = await decodeAudio(audio)
  const text = await runAi(
    { task: 'transcribe', model: engine.slice(BROWSER_PREFIX.length), audio: samples, language: WHISPER_LANGUAGE[lang] },
    onProgress,
  )
  return text.trim()
}
