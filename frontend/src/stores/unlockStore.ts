import { create } from 'zustand'
import type { LLMProviderId } from '@/shared/llm/types'

// Session-only store: holds decrypted API keys in memory. NEVER persisted to
// localStorage. Lost on tab close / hard reload — the user re-enters the master
// password on next session.

type RemoteProviderId = Exclude<LLMProviderId, 'ollama' | 'compatible' | 'browser'>

interface UnlockState {
  masterPassword: string | null
  /** Decrypted GitHub storage token. Memory only. */
  githubToken: string | null
  setGitHubToken: (token: string | null) => void
  decryptedKeys: Partial<Record<RemoteProviderId, string>>
  setMasterPassword: (password: string | null) => void
  /** Decrypted keys of OpenAI-compatible connections, by connection id. */
  connectionKeys: Record<string, string>
  setConnectionKey: (id: string, key: string | null) => void
  setDecryptedKey: (provider: RemoteProviderId, key: string) => void
  clearProvider: (provider: RemoteProviderId) => void
  lock: () => void
}

export const useUnlockStore = create<UnlockState>((set) => ({
  masterPassword: null,
  decryptedKeys: {},
  githubToken: null,
  connectionKeys: {},
  setConnectionKey: (id, key) =>
    set((state) => {
      const next = { ...state.connectionKeys }
      if (key) next[id] = key
      else delete next[id]
      return { connectionKeys: next }
    }),
  setGitHubToken: (token) => set({ githubToken: token }),
  setMasterPassword: (password) => set({ masterPassword: password }),
  setDecryptedKey: (provider, key) =>
    set((state) => ({ decryptedKeys: { ...state.decryptedKeys, [provider]: key } })),
  clearProvider: (provider) =>
    set((state) => {
      const next = { ...state.decryptedKeys }
      delete next[provider]
      return { decryptedKeys: next }
    }),
  lock: () => set({ masterPassword: null, decryptedKeys: {}, connectionKeys: {}, githubToken: null }),
}))
