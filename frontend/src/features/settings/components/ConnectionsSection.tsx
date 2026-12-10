import { t } from '@/i18n'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/shared/ui/Button'
import { LockedSecret } from '@/components/MasterPassword'
import { buildProvider } from '@/shared/llm/registry'
import { sealSecret } from '@/shared/crypto/vault'
import { originOf, useSettingsStore, type Connection } from '@/stores/settingsStore'
import { useUnlockStore } from '@/stores/unlockStore'

const PRESETS = [
  { name: 'Ollama', baseUrl: 'http://localhost:11434/v1' },
  { name: 'LM Studio', baseUrl: 'http://localhost:1234/v1' },
  { name: 'llama.cpp', baseUrl: 'http://localhost:8080/v1' },
  { name: 'Jan', baseUrl: 'http://localhost:1337/v1' },
  { name: 'vLLM', baseUrl: 'http://localhost:8000/v1' },
  { name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1' },
  { name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1' },
]

const inputClass =
  'w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

const emptyConnection = (): Connection => ({
  id: Date.now().toString(36),
  ...PRESETS[0],
  models: [],
  model: '',
})

export function ConnectionsSection() {
  const connections = useSettingsStore((s) => s.connections)
  const activeId = useSettingsStore((s) => s.activeConnectionId)
  const [editing, setEditing] = useState<Connection | null>(null)
  const active = connections.find((c) => c.id === activeId) ?? connections[0]

  return (
    <div className="space-y-3">
      {connections.map((c) => (
        <div key={c.id} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
          <div className="min-w-0 flex-1">
            <p className="font-medium">{c.name}{active?.id === c.id ? ' ✓' : ''}</p>
            <p className="truncate text-xs text-muted-foreground">{c.baseUrl} · {c.models.join(', ')}</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => useSettingsStore.getState().selectModel(c.id, c.model)}>
            {t('Usar')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setEditing(c)}>{t('Editar')}</Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              useSettingsStore.getState().removeConnection(c.id)
              useUnlockStore.getState().setConnectionKey(c.id, null)
              if (editing?.id === c.id) setEditing(null)
            }}
          >
            {t('Eliminar')}
          </Button>
        </div>
      ))}
      {editing ? (
        <ConnectionForm key={editing.id} initial={editing} onClose={() => setEditing(null)} />
      ) : (
        <Button variant="outline" onClick={() => setEditing(emptyConnection())}>{t('Agregar conexión')}</Button>
      )}
    </div>
  )
}

function ConnectionForm({ initial, onClose }: { initial: Connection; onClose: () => void }) {
  const [draft, setDraft] = useState(initial)
  const [apiKey, setApiKey] = useState('')
  const [available, setAvailable] = useState<string[]>(initial.models)
  const [manual, setManual] = useState('')
  const [testing, setTesting] = useState(false)
  const storedKey = useUnlockStore((s) => s.connectionKeys[initial.id])
  const sameServer = originOf(draft.baseUrl) === originOf(initial.baseUrl)
  const locked = Boolean(initial.encryptedApiKey) && !storedKey

  const validUrl = /^https?:\/\/[^/]/i.test(draft.baseUrl)

  const set = (patch: Partial<Connection>) => {
    // A typed key belongs to the server it was typed for.
    if (patch.baseUrl !== undefined && originOf(patch.baseUrl) !== originOf(draft.baseUrl)) setApiKey('')
    setDraft((d) => ({ ...d, ...patch }))
  }

  const removeKey = () => {
    const { connections, saveConnection } = useSettingsStore.getState()
    const current = connections.find((c) => c.id === initial.id)
    if (current) saveConnection({ ...current, encryptedApiKey: undefined })
    useUnlockStore.getState().setConnectionKey(initial.id, null)
    onClose()
  }

  const toggleModel = (model: string, checked: boolean) =>
    set({ models: checked ? [...draft.models, model] : draft.models.filter((m) => m !== model) })

  const addManual = () => {
    const model = manual.trim()
    if (!model) return
    setAvailable((list) => (list.includes(model) ? list : [...list, model]))
    if (!draft.models.includes(model)) set({ models: [...draft.models, model] })
    setManual('')
  }

  const test = async () => {
    setTesting(true)
    try {
      const provider = buildProvider(
        { provider: 'compatible', baseUrl: draft.baseUrl, model: draft.model },
        { apiKey: apiKey || (sameServer ? storedKey : undefined) },
      )
      const list = (await provider.listModels()).map((m) => m.name)
      setAvailable([...new Set([...draft.models, ...list])])
      toast.success(t('Conexión correcta: {count} modelos disponibles', { count: list.length }))
    } catch (err) {
      toast.error(
        t('Falló la conexión: {message}', { message: err instanceof Error ? err.message : t('Error desconocido') }),
      )
    } finally {
      setTesting(false)
    }
  }

  const save = async () => {
    try {
      // Read the store, not the form snapshot: "Migrate" may have replaced the envelope.
      const current = useSettingsStore.getState().connections.find((c) => c.id === initial.id)
      const keptKey = sameServer ? current?.encryptedApiKey : undefined
      const encryptedApiKey = apiKey ? await sealSecret(apiKey) : keptKey
      const model = draft.models.includes(draft.model) ? draft.model : draft.models[0]
      const { saveConnection, selectModel } = useSettingsStore.getState()
      saveConnection({ ...draft, model, encryptedApiKey })
      if (apiKey || !sameServer) useUnlockStore.getState().setConnectionKey(draft.id, apiKey || null)
      selectModel(draft.id, model)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('Error desconocido'))
    }
  }

  const field = (id: string, label: string, value: string, onChange: (v: string) => void, type = 'text') => (
    <div className="space-y-1">
      <label className="block text-sm font-medium" htmlFor={`connection-${id}`}>{label}</label>
      <input
        id={`connection-${id}`}
        type={type}
        autoComplete="off"
        className={inputClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div className="space-y-1">
        <label className="block text-sm font-medium" htmlFor="connection-preset">{t('Preajuste')}</label>
        <select
          id="connection-preset"
          className={inputClass}
          value={PRESETS.find((p) => p.baseUrl === draft.baseUrl)?.name ?? ''}
          onChange={(e) => {
            const preset = PRESETS.find((p) => p.name === e.target.value)
            set(preset ?? { name: '', baseUrl: '' })
            setAvailable([])
            set({ models: [] })
          }}
        >
          {PRESETS.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
          <option value="">{t('Manual')}</option>
        </select>
      </div>
      {field('name', t('Nombre'), draft.name, (name) => set({ name }))}
      {field('url', t('URL base'), draft.baseUrl, (baseUrl) => set({ baseUrl }))}
      {locked && sameServer ? (
        <LockedSecret
          id={`connection:${initial.id}`}
          name={initial.name}
          onForget={() => {
            useSettingsStore.getState().saveConnection({ ...initial, encryptedApiKey: undefined })
            onClose()
          }}
        />
      ) : (
        field('key', t('API key (opcional)'), apiKey, setApiKey, 'password')
      )}
      {initial.encryptedApiKey && !locked && sameServer && (
        <Button type="button" size="sm" variant="outline" onClick={removeKey}>
          {t('Quitar la clave guardada')}
        </Button>
      )}
      <div className="flex items-center gap-3 flex-wrap">
        <Button type="button" variant="outline" onClick={test} disabled={testing || !validUrl}>
          {testing ? t('Probando...') : t('Probar y listar modelos')}
        </Button>
        <a
          href={`${draft.baseUrl.replace(/\/+$/, '')}/models`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-blue-500 hover:text-blue-600"
        >
          {t('Abrir la lista de modelos →')}
        </a>
      </div>
      <p className="text-xs text-muted-foreground">
        {t('El servidor debe permitir este sitio (CORS). En Ollama define OLLAMA_ORIGINS={origin}; en LM Studio activa CORS.', { origin: window.location.origin })}
      </p>
      {available.length > 0 && (
        <fieldset className="max-h-48 overflow-auto space-y-1 text-sm">
          <legend className="text-sm font-medium">{t('Modelos disponibles para elegir')}</legend>
          {available.map((model) => (
            <label key={model} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.models.includes(model)}
                onChange={(e) => toggleModel(model, e.target.checked)}
              />
              {model}
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex items-end gap-2">
        <div className="flex-1">{field('manual', t('Agregar un modelo a mano'), manual, setManual)}</div>
        <Button type="button" variant="outline" onClick={addManual}>{t('Añadir')}</Button>
      </div>
      {field('stt', t('Modelo de transcripción (opcional)'), draft.sttModel ?? '', (sttModel) => set({ sttModel }))}
      {field('tts', t('Modelo de voz (opcional)'), draft.ttsModel ?? '', (ttsModel) => set({ ttsModel }))}
      {draft.ttsModel && field('voice', t('Voz'), draft.ttsVoice ?? '', (ttsVoice) => set({ ttsVoice }))}
      <div className="flex gap-2">
        <Button type="button" onClick={save} disabled={!draft.name.trim() || !validUrl || draft.models.length === 0}>
          {t('Guardar conexión')}
        </Button>
        <Button type="button" variant="outline" onClick={onClose}>{t('Cancelar')}</Button>
      </div>
    </div>
  )
}
