import { t } from '@/i18n'
import { PROVIDER_LABELS } from '@/shared/llm/registry'
import { useSettingsStore, type RemoteProviderId } from '@/stores/settingsStore'

/** Header selector, shown whenever there is more than one model to choose from. */
export function ModelSwitcher() {
  const { activeProvider, activeConnectionId, connections, ollama, remoteProviders, setActiveProvider, selectModel, browserModel, browserModels, selectBrowserModel } =
    useSettingsStore()

  const offeredBrowserModels =
    activeProvider === 'browser' && !browserModels.includes(browserModel) ? [...browserModels, browserModel] : browserModels

  const groups = [
    { label: PROVIDER_LABELS.ollama, options: [{ value: 'ollama||', text: ollama.model }] },
    ...Object.entries(remoteProviders).map(([id, entry]) => ({
      label: PROVIDER_LABELS[id as RemoteProviderId],
      options: [{ value: `${id}||`, text: entry?.model ?? '' }],
    })),
    ...(offeredBrowserModels.length
      ? [{
          label: PROVIDER_LABELS.browser,
          options: offeredBrowserModels.map((model) => ({ value: `browser||${model}`, text: model.split('/').pop() ?? model })),
        }]
      : []),
    ...connections.map((c) => ({
      label: c.name,
      options: c.models.map((model) => ({ value: `compatible|${c.id}|${model}`, text: model })),
    })),
  ]
  if (groups.reduce((total, group) => total + group.options.length, 0) < 2) return null

  const connection = connections.find((c) => c.id === activeConnectionId) ?? connections[0]
  const current =
    activeProvider === 'compatible'
      ? `compatible|${connection?.id}|${connection?.model}`
      : `${activeProvider}||${activeProvider === 'browser' ? browserModel : ''}`

  const change = (value: string) => {
    const [provider, id, ...model] = value.split('|')
    if (provider === 'compatible') selectModel(id, model.join('|'))
    else if (provider === 'browser') selectBrowserModel(model.join('|'))
    else setActiveProvider(provider as 'ollama' | RemoteProviderId)
  }

  return (
    <select
      aria-label={t('Modelo activo')}
      value={current}
      onChange={(e) => change(e.target.value)}
      className="max-w-[16rem] text-xs rounded-md border border-input bg-background px-1.5 py-1"
    >
      {groups.map((group) => (
        <optgroup key={group.label} label={group.label}>
          {group.options.map((option) => (
            <option key={option.value} value={option.value}>{option.text}</option>
          ))}
        </optgroup>
      ))}
    </select>
  )
}
