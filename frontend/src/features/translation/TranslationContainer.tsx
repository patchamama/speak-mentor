import { useFaviconProgress } from '@/shared/hooks/useFaviconProgress'
import { useTranslation } from './hooks/useTranslation'
import { TranslationView } from './TranslationView'
import { useCallback } from 'react'
import { useActiveLLMProvider } from '@/shared/llm/hooks'
import { useSettingsStore } from '@/stores/settingsStore'
import { addSubtitles } from './formatSource'
import type { Lang } from '@/shared/types'

export function TranslationContainer() {
  const { result, rawError, loading, saving, savedSessionId, translate, save } = useTranslation()

  useFaviconProgress('translation', loading ? 50 : null)

  const { provider } = useActiveLLMProvider()
  const engine = useSettingsStore((s) => s.translationOptions.engine)
  // Small in-browser models and OPUS-MT are not used to invent subtitles.
  const enhance = useCallback(
    async (markdown: string, lang: Lang) =>
      provider && provider.id !== 'browser' && engine !== 'opus' ? addSubtitles(markdown, lang, provider) : markdown,
    [provider, engine],
  )

  return (
    <TranslationView
      result={result}
      rawError={rawError}
      loading={loading}
      saving={saving}
      savedSessionId={savedSessionId}
      onTranslate={translate}
      onSave={save}
      onEnhance={enhance}
    />
  )
}
