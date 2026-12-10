import { getLanguage, t } from '@/i18n'
import { useState } from 'react'
import { toast } from 'sonner'
import { buildPrompt } from '@/shared/ollama/promptBuilder'
import { translateText, OllamaParseError } from '@/shared/ollama/client'
import { saveSession } from '@/shared/storage'
import { useSettingsStore } from '@/stores/settingsStore'
import { useActiveLLMProvider } from '@/shared/llm/hooks'
import { PROVIDER_LABELS } from '@/shared/llm/registry'
import type { CEFRLevel, Lang } from '@/shared/types'
import type { TranslationResponse } from '@/shared/ollama/schemas'

interface UseTranslationReturn {
  result: TranslationResponse | null
  rawError: string | null
  loading: boolean
  saving: boolean
  savedSessionId: number | null
  translate: (text: string, sourceLang: Lang, targetLang: Lang, level: CEFRLevel) => Promise<void>
  save: (text: string, sourceLang: Lang, targetLang: Lang, level: CEFRLevel) => Promise<void>
  reset: () => void
}

export function useTranslation(): UseTranslationReturn {
  const { modelParams, prompts, setLastTranslationLevel, translationOptions } = useSettingsStore()
  const { provider, locked, config } = useActiveLLMProvider()
  const [result, setResult] = useState<TranslationResponse | null>(null)
  const [rawError, setRawError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedSessionId, setSavedSessionId] = useState<number | null>(null)

  const translate = async (text: string, sourceLang: Lang, targetLang: Lang, level: CEFRLevel) => {
    if (!provider) {
      toast.error(
        locked
          ? t('{name} está bloqueado o sin configurar: introduce la clave maestra en Configuración → Conexión y almacenamiento.', { name: PROVIDER_LABELS[locked] })
          : t('Configura un proveedor de LLM en Configuración → Conexión y almacenamiento.'),
      )
      return
    }
    setLoading(true)
    setRawError(null)
    setResult(null)
    setSavedSessionId(null)
    setLastTranslationLevel(level)
    try {
      const prompt = buildPrompt({
        mode: 'translation', text, sourceLang, targetLang, level,
        systemOverride: prompts.translationSystem,
        explanationLang: getLanguage(),
        modelParams,
        simplify: translationOptions.simplify,
        extraInstructions: translationOptions.customize ? translationOptions.instructions : undefined,
      })
      const response = await translateText(provider, prompt)
      setResult(response)
    } catch (err) {
      if (err instanceof OllamaParseError) {
        setRawError(err.rawOutput)
        toast.error(t('El modelo devolvió una respuesta inválida.'))
      } else {
        toast.error(t('Error al conectar con el proveedor. Revisa la configuración.'))
      }
    } finally {
      setLoading(false)
    }
  }

  const save = async (text: string, sourceLang: Lang, targetLang: Lang, level: CEFRLevel) => {
    if (!result) return
    setSaving(true)
    try {
      const { session_id } = await saveSession({
        mode: 'translation',
        source_lang: sourceLang,
        target_lang: targetLang,
        level,
        input_text: text,
        output_text: result.translation,
        raw_llm: JSON.stringify(result),
        model: config?.model,
        errors: [],
      })
      setSavedSessionId(session_id)
      toast.success(t('Sesión guardada'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('Error al guardar la sesión'))
    } finally {
      setSaving(false)
    }
  }

  const reset = () => {
    setResult(null)
    setRawError(null)
    setSavedSessionId(null)
  }

  return { result, rawError, loading, saving, savedSessionId, translate, save, reset }
}
