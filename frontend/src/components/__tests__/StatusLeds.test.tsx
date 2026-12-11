import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import { StatusLeds } from '../StatusLeds'
import { useUnlockStore } from '@/stores/unlockStore'
import { useGitHubActivityStore } from '@/stores/githubActivityStore'
import { useOllamaActivityStore } from '@/stores/ollamaActivityStore'
import { useSettingsStore } from '@/stores/settingsStore'

const dot = (name: string) => screen.getByText(name).previousElementSibling!.className

describe('StatusLeds', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    useUnlockStore.setState({ githubToken: null })
    useGitHubActivityStore.setState({ writing: 0 })
    useOllamaActivityStore.setState({ busy: false })
    useSettingsStore.setState({ activeProvider: 'ollama' })
  })

  it('is green for a valid GitHub token and blinks while saving', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
    useSettingsStore.setState({ activeProvider: 'browser' })
    render(<StatusLeds />)
    expect(dot('GH')).not.toContain('bg-green')
    act(() => useUnlockStore.setState({ githubToken: 'token' }))
    await waitFor(() => expect(dot('GH')).toContain('bg-green-500'))
    expect(dot('GH')).not.toContain('animate-pulse')
    act(() => useGitHubActivityStore.setState({ writing: 1 }))
    expect(dot('GH')).toContain('animate-pulse')
  })

  it('is red for a rejected token', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }))
    useUnlockStore.setState({ githubToken: 'bad' })
    useSettingsStore.setState({ activeProvider: 'browser' })
    render(<StatusLeds />)
    await waitFor(() => expect(dot('GH')).toContain('bg-red-500'))
  })

  it('labels the LLM light and blinks it while the model works', async () => {
    useSettingsStore.setState({ activeProvider: 'browser' })
    render(<StatusLeds />)
    await waitFor(() => expect(dot('LLM')).toContain('bg-green-500'))
    act(() => useOllamaActivityStore.setState({ busy: true }))
    expect(dot('LLM')).toContain('animate-pulse')
  })
})
