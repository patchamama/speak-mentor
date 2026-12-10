import ky from 'ky'
import { useSettingsStore, type Connection } from '@/stores/settingsStore'
import { useUnlockStore } from '@/stores/unlockStore'

/** The connection used for speech: the active one if it has a voice model, else the first that does. */
export function useSpeechConnection(): { connection: Connection; apiKey?: string } | null {
  const connections = useSettingsStore((s) => s.connections)
  const activeId = useSettingsStore((s) => s.activeConnectionId)
  const keys = useUnlockStore((s) => s.connectionKeys)
  const usable = connections.filter((c) => c.ttsModel && (!c.encryptedApiKey || keys[c.id]))
  const connection = usable.find((c) => c.id === activeId) ?? usable[0]
  return connection ? { connection, apiKey: keys[connection.id] } : null
}

export async function synthesize(connection: Connection, apiKey: string | undefined, input: string): Promise<string> {
  const audio = await ky
    .post(`${connection.baseUrl.replace(/\/+$/, '')}/audio/speech`, {
      headers: apiKey ? { authorization: `Bearer ${apiKey}` } : {},
      json: { model: connection.ttsModel, voice: connection.ttsVoice || 'alloy', input },
      timeout: 120_000,
    })
    .blob()
  return URL.createObjectURL(audio)
}
