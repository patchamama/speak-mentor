import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ModelSwitcher } from '@/components/ModelSwitcher'
import { useSettingsStore } from '@/stores/settingsStore'

describe('ModelSwitcher', () => {
  beforeEach(() => useSettingsStore.setState({ connections: [], remoteProviders: {}, activeProvider: 'ollama' }))

  it('stays hidden with a single model', () => {
    render(<ModelSwitcher />)
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  it('offers every model and switches to the chosen one', () => {
    useSettingsStore.getState().saveConnection({ id: 'c1', name: 'LM Studio', baseUrl: 'http://x/v1', models: ['a', 'b'], model: 'a' })
    render(<ModelSwitcher />)
    expect(screen.getAllByRole('option')).toHaveLength(3)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'compatible|c1|b' } })
    expect(useSettingsStore.getState().connections[0].model).toBe('b')
    expect(useSettingsStore.getState().activeProvider).toBe('compatible')
  })
})

describe('ModelSwitcher with the browser provider', () => {
  it('shows the active browser model even before it was downloaded', () => {
    useSettingsStore.setState({ connections: [], remoteProviders: {}, browserModels: [], activeProvider: 'browser', browserModel: 'org/tiny' })
    render(<ModelSwitcher />)
    expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe('browser||org/tiny')
  })
})
