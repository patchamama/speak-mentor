import { getLanguage, t } from '@/i18n'
import { useState } from 'react'
import { toast } from 'sonner'
import { buildPrompt } from '@/shared/ollama/promptBuilder'
import { translateText, OllamaParseError } from '@/shared/ollama/client'
import { saveSession } from '@/shared/storage'
import { useSettingsStore } from '@/stores/settingsStore'
import { useActiveLLMProvider } from '@/shared/llm/hooks'
import { opusModel, translateWithOpus } from '../opus'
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
  const { provider, config } = useActiveLLMProvider()
  const [usedModel, setUsedModel] = useState<string>()
  const [result, setResult] = useState<TranslationResponse | null>(null)
  const [rawError, setRawError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedSessionId, setSavedSessionId] = useState<number | null>(null)

  const translate = async (text: string, sourceLang: Lang, targetLang: Lang, level: CEFRLevel) => {
    setLoading(true)
    setRawError(null)
    setResult(null)
    setSavedSessionId(null)
    setLastTranslationLevel(level)

    const translateOffline = async () => {
      try {
        setResult(await translateWithOpus(text, sourceLang, targetLang, level))
        setUsedModel(opusModel(sourceLang, targetLang))
      } catch (err) {
        toast.error(t('OPUS-MT no pudo traducir: {message}', { message: err instanceof Error ? err.message : String(err) }))
      }
    }
    const fallBack = async () => {
      toast.warning(t('No hay un LLM disponible: se traduce con OPUS-MT en el navegador.'))
      await translateOffline()
    }

    try {
      if (translationOptions.engine === 'opus') return await translateOffline()
      if (!provider) return await fallBack()
      const prompt = buildPrompt({
        mode: 'translation', text, sourceLang, targetLang, level,
        systemOverride: prompts.translationSystem,
        explanationLang: getLanguage(),
        modelParams,
        simplify: translationOptions.simplify,
        extraInstructions: translationOptions.customize ? translationOptions.instructions : undefined,
      })
      setResult(await translateText(provider, prompt))
      setUsedModel(config?.model)
    } catch (err) {
      if (err instanceof OllamaParseError) {
        setRawError(err.rawOutput)
        toast.error(t('El modelo devolvió una respuesta inválida.'))
      } else {
        await fallBack()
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
        model: usedModel,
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
