import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { ConnectionsSection } from '../components/ConnectionsSection'
import { useSettingsStore } from '@/stores/settingsStore'
import { useUnlockStore } from '@/stores/unlockStore'

const oldEnvelope = { v: 1, salt: 'old', iv: '', ct: '' } as const
const newEnvelope = { v: 1, salt: 'new', iv: '', ct: '' } as const
const connection = { id: 'c1', name: 'A', baseUrl: 'https://a.example/v1', models: ['m'], model: 'm', encryptedApiKey: oldEnvelope }

/** Opens the editor, then re-encrypts the key as "Migrate" does. */
function editAndMigrate() {
  render(<ConnectionsSection />)
  fireEvent.click(screen.getByText('Editar'))
  act(() => useSettingsStore.getState().saveConnection({ ...connection, encryptedApiKey: newEnvelope }))
}

const save = () => fireEvent.click(screen.getByText('Guardar conexión'))
const stored = () => useSettingsStore.getState().connections[0]

describe('ConnectionsSection keys', () => {
  beforeEach(() => {
    useSettingsStore.setState({ connections: [connection], activeConnectionId: 'c1' })
    useUnlockStore.getState().lock()
    useUnlockStore.getState().setConnectionKey('c1', 'sk-a')
  })

  it('keeps the migrated key on save', async () => {
    editAndMigrate()
    save()
    await waitFor(() => expect(screen.queryByText('Guardar conexión')).toBeNull())
    expect(stored().encryptedApiKey).toEqual(newEnvelope)
  })

  it('never moves a stored key to another server', async () => {
    editAndMigrate()
    fireEvent.change(screen.getByLabelText('URL base'), { target: { value: 'https://b.example/v1' } })
    save()
    await waitFor(() => expect(stored().baseUrl).toBe('https://b.example/v1'))
    expect(stored().encryptedApiKey).toBeUndefined()
    expect(useUnlockStore.getState().connectionKeys.c1).toBeUndefined()
  })

  it('discards a typed key when the server changes and rejects URLs without a scheme', () => {
    render(<ConnectionsSection />)
    fireEvent.click(screen.getByText('Editar'))
    fireEvent.change(screen.getByLabelText('API key (opcional)'), { target: { value: 'sk-typed' } })
    fireEvent.change(screen.getByLabelText('URL base'), { target: { value: 'api.groq.com/openai/v1' } })
    expect(screen.getByLabelText<HTMLInputElement>('API key (opcional)').value).toBe('')
    expect(screen.getByText<HTMLButtonElement>('Probar y listar modelos').disabled).toBe(true)
    expect(screen.getByText<HTMLButtonElement>('Guardar conexión').disabled).toBe(true)
  })

  it('can remove a stored key and keep the connection', () => {
    render(<ConnectionsSection />)
    fireEvent.click(screen.getByText('Editar'))
    fireEvent.click(screen.getByText('Quitar la clave guardada'))
    expect(stored().encryptedApiKey).toBeUndefined()
    expect(useUnlockStore.getState().connectionKeys.c1).toBeUndefined()
  })
})
