import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { CORRECTION_SYSTEM_TEMPLATE } from '@/shared/ollama/templates/correction-system'
import { TRANSLATION_SYSTEM_TEMPLATE } from '@/shared/ollama/templates/translation-system'
import { VOCABULARY_SYSTEM_TEMPLATE } from '@/shared/ollama/templates/vocabulary-system'
import { EXERCISES_SYSTEM_TEMPLATE } from '@/shared/ollama/templates/exercises-system'
import type { OllamaConfig, ModelParams, PromptOverrides, CEFRLevel, CorrectionPipelineConfig } from '@/shared/types'
import { DEFAULT_PIPELINE_CONFIG } from '@/shared/types'
import type { LLMProviderId } from '@/shared/llm/types'
import type { EncryptedSecret } from '@/shared/crypto/secret'

export type RemoteProviderId = Exclude<LLMProviderId, 'ollama' | 'compatible' | 'browser'>

export interface Connection {
  id: string
  name: string
  baseUrl: string
  /** Models offered in the header switcher. */
  models: string[]
  model: string
  encryptedApiKey?: EncryptedSecret
  ttsModel?: string
  ttsVoice?: string
  sttModel?: string
}

export interface RemoteProviderEntry {
  // Encrypted local key (PBKDF2 + AES-GCM). Optional when useBackend is true —
  // OpenAI always uses backend, so no envelope is stored.
  encryptedApiKey?: EncryptedSecret
  model: string
  baseUrl?: string
  // When true, requests go through the Flask /api/llm/* proxy with a server-
  // side key from env vars. Forced true for OpenAI (CORS blocks direct browser
  // calls). Optional for Anthropic/Gemini.
  useBackend?: boolean
}

export type RemoteProvidersMap = Partial<Record<RemoteProviderId, RemoteProviderEntry>>

export const DEFAULT_MODEL_PARAMS: ModelParams = {
  temperature: 0.2,
  top_p: 0.9,
  num_ctx: 4096,
  timeout: 600000, // 10 min
}

export interface ExtendedPromptOverrides extends PromptOverrides {
  vocabularySystem: string
  exercisesSystem: string
}

interface SettingsState {
  activeProvider: LLMProviderId
  ollama: OllamaConfig
  remoteProviders: RemoteProvidersMap
  modelParams: ModelParams
  prompts: ExtendedPromptOverrides
  pipeline: CorrectionPipelineConfig
  lastCorrectionLevel: CEFRLevel
  lastTranslationLevel: CEFRLevel
  setActiveProvider: (provider: LLMProviderId) => void
  setOllama: (config: Partial<OllamaConfig>) => void
  setRemoteProvider: (provider: RemoteProviderId, entry: RemoteProviderEntry) => void
  updateRemoteProvider: (provider: RemoteProviderId, patch: Partial<RemoteProviderEntry>) => void
  removeRemoteProvider: (provider: RemoteProviderId) => void
  setModelParams: (params: Partial<ModelParams>) => void
  setPrompts: (overrides: Partial<ExtendedPromptOverrides>) => void
  resetPrompts: () => void
  setPipeline: (config: Partial<CorrectionPipelineConfig>) => void
  setLastCorrectionLevel: (level: CEFRLevel) => void
  setLastTranslationLevel: (level: CEFRLevel) => void
  /** `browser:<model>` or `connection:<id>`. */
  transcriptionEngine: string
  setTranscriptionEngine: (engine: string) => void
  browserModel: string
  /** Browser models the user has chosen at least once; offered in the header switcher. */
  browserModels: string[]
  selectBrowserModel: (model: string) => void
  connections: Connection[]
  activeConnectionId: string | null
  saveConnection: (connection: Connection) => void
  removeConnection: (id: string) => void
  selectModel: (connectionId: string, model: string) => void
  translationOptions: TranslationOptions
  setTranslationOptions: (patch: Partial<TranslationOptions>) => void
}

export interface TranslationOptions {
  /** `opus` translates in the browser without any LLM. Absent means `llm`. */
  engine?: 'llm' | 'opus'
  joinLines: boolean
  simplify: boolean
  customize: boolean
  instructions: string
}

export function originOf(url: string): string {
  try {
    return new URL(url).origin
  } catch {
    return url
  }
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      activeProvider: 'ollama',
      ollama: {
        url: 'http://localhost',
        port: 11434,
        model: 'translategemma:12b',
        keepAlive: -1,
      },
      remoteProviders: {},
      modelParams: DEFAULT_MODEL_PARAMS,
      prompts: {
        correctionSystem: CORRECTION_SYSTEM_TEMPLATE,
        translationSystem: TRANSLATION_SYSTEM_TEMPLATE,
        vocabularySystem: VOCABULARY_SYSTEM_TEMPLATE,
        exercisesSystem: EXERCISES_SYSTEM_TEMPLATE,
      },
      pipeline: DEFAULT_PIPELINE_CONFIG,
      lastCorrectionLevel: 'B1',
      lastTranslationLevel: 'B1',
      setActiveProvider: (provider) => set({ activeProvider: provider }),
      setOllama: (config) =>
        set((state) => ({ ollama: { ...state.ollama, ...config } })),
      setRemoteProvider: (provider, entry) =>
        set((state) => ({ remoteProviders: { ...state.remoteProviders, [provider]: entry } })),
      updateRemoteProvider: (provider, patch) =>
        set((state) => {
          const current = state.remoteProviders[provider]
          if (!current) return state
          return {
            remoteProviders: {
              ...state.remoteProviders,
              [provider]: { ...current, ...patch },
            },
          }
        }),
      removeRemoteProvider: (provider) =>
        set((state) => {
          const next = { ...state.remoteProviders }
          delete next[provider]
          return { remoteProviders: next }
        }),
      setModelParams: (params) =>
        set((state) => ({ modelParams: { ...state.modelParams, ...params } })),
      setPrompts: (overrides) =>
        set((state) => ({ prompts: { ...state.prompts, ...overrides } })),
      resetPrompts: () =>
        set(() => ({
          prompts: {
            correctionSystem: CORRECTION_SYSTEM_TEMPLATE,
            translationSystem: TRANSLATION_SYSTEM_TEMPLATE,
            vocabularySystem: VOCABULARY_SYSTEM_TEMPLATE,
            exercisesSystem: EXERCISES_SYSTEM_TEMPLATE,
          },
        })),
      setPipeline: (config) =>
        set((state) => ({ pipeline: { ...state.pipeline, ...config } })),
      setLastCorrectionLevel: (level) => set({ lastCorrectionLevel: level }),
      setLastTranslationLevel: (level) => set({ lastTranslationLevel: level }),
      transcriptionEngine: 'browser:onnx-community/whisper-base',
      setTranscriptionEngine: (transcriptionEngine) => set({ transcriptionEngine }),
      browserModel: 'onnx-community/gemma-3-1b-it-ONNX',
      browserModels: [],
      selectBrowserModel: (model) =>
        set((state) => ({
          activeProvider: 'browser',
          browserModel: model,
          browserModels: state.browserModels.includes(model) ? state.browserModels : [...state.browserModels, model],
        })),
      connections: [],
      activeConnectionId: null,
      saveConnection: (connection) =>
        set((state) => {
          const previous = state.connections.find((c) => c.id === connection.id)
          if (!previous) return { connections: [...state.connections, connection] }
          // A stored key never follows the connection to a different server.
          const leaksKey =
            originOf(previous.baseUrl) !== originOf(connection.baseUrl) &&
            connection.encryptedApiKey === previous.encryptedApiKey
          const next = leaksKey ? { ...connection, encryptedApiKey: undefined } : connection
          return { connections: state.connections.map((c) => (c.id === next.id ? next : c)) }
        }),
      removeConnection: (id) =>
        set((state) => ({
          connections: state.connections.filter((c) => c.id !== id),
          ...(state.transcriptionEngine === `connection:${id}` && {
            transcriptionEngine: 'browser:onnx-community/whisper-base',
          }),
          ...(state.activeConnectionId === id && { activeConnectionId: null, activeProvider: 'ollama' as const }),
        })),
      selectModel: (connectionId, model) =>
        set((state) => ({
          activeProvider: 'compatible',
          activeConnectionId: connectionId,
          connections: state.connections.map((c) => (c.id === connectionId ? { ...c, model } : c)),
        })),
      translationOptions: { joinLines: true, simplify: false, customize: false, instructions: '' },
      setTranslationOptions: (patch) =>
        set((state) => ({ translationOptions: { ...state.translationOptions, ...patch } })),
    }),
    {
      name: 'speak-mentor-settings',
      version: 6,
      migrate: (persisted, version) => {
        const p = persisted as Partial<SettingsState>
        // v0→v4: reset all prompts to latest defaults
        if (version < 4) {
          return {
            ...p,
            prompts: {
              correctionSystem: CORRECTION_SYSTEM_TEMPLATE,
              translationSystem: TRANSLATION_SYSTEM_TEMPLATE,
              vocabularySystem: VOCABULARY_SYSTEM_TEMPLATE,
              exercisesSystem: EXERCISES_SYSTEM_TEMPLATE,
            },
            pipeline: DEFAULT_PIPELINE_CONFIG,
          }
        }
        // v4→v5: bump timeout from 5 min to 10 min for users still on the old default
        if (version < 5) {
          const params = p.modelParams as ModelParams | undefined
          return {
            ...p,
            modelParams: {
              ...DEFAULT_MODEL_PARAMS,
              ...params,
              timeout: params?.timeout === 300000 ? 600000 : (params?.timeout ?? 600000),
            },
            activeProvider: 'ollama',
            remoteProviders: {},
          }
        }
        // v5→v6: introduce multi-provider fields with safe defaults
        if (version < 6) {
          return {
            ...p,
            activeProvider: p.activeProvider ?? 'ollama',
            remoteProviders: p.remoteProviders ?? {},
          }
        }
        return p
      },
      merge: (persisted, current) => {
        const p = persisted as Partial<SettingsState>
        return {
          ...current,
          ...p,
          activeProvider: p.activeProvider ?? current.activeProvider,
          remoteProviders: p.remoteProviders ?? current.remoteProviders,
          prompts: {
            ...current.prompts,
            ...(p.prompts ?? {}),
            vocabularySystem: p.prompts?.vocabularySystem || VOCABULARY_SYSTEM_TEMPLATE,
            exercisesSystem: p.prompts?.exercisesSystem || EXERCISES_SYSTEM_TEMPLATE,
          },
          pipeline: {
            ...current.pipeline,
            ...(p.pipeline ?? {}),
          },
        }
      },
    }
  )
)
