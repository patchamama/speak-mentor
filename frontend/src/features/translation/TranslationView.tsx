import { msg, t } from '@/i18n'
import { useState, useCallback, useRef } from 'react'
import { Button } from '@/shared/ui/Button'
import { Spinner } from '@/shared/ui/Spinner'
import { useElapsedTimer } from '@/shared/hooks/useElapsedTimer'
import { LevelSelector } from '@/shared/ui/LevelSelector'
import { InputHistory } from '@/shared/ui/InputHistory'
import { useInputHistory } from '@/shared/hooks/useInputHistory'
import { useSettingsStore } from '@/stores/settingsStore'
import { cn } from '@/lib/utils'
import { Markdown } from '@/shared/ui/Markdown'
import { SpeakButton } from '@/shared/speech/SpeakButton'
import { DictateButton } from '@/shared/speech/DictateButton'
import { reflowText } from './reflowText'
import { formatSource } from './formatSource'
import { downloadMarkdown } from '@/shared/ui/downloadMarkdown'
import { useTabContent } from '@/stores/contentStore'
import type { CEFRLevel, Lang } from '@/shared/types'
import type { TranslationResponse } from '@/shared/ollama/schemas'

interface TranslationViewProps {
  result: TranslationResponse | null
  rawError: string | null
  loading: boolean
  saving: boolean
  savedSessionId: number | null
  onTranslate: (text: string, sourceLang: Lang, targetLang: Lang, level: CEFRLevel) => void
  onSave: (text: string, sourceLang: Lang, targetLang: Lang, level: CEFRLevel) => void
  /** Improves the rendered source, for example with subtitles from the model. */
  onEnhance?: (markdown: string, lang: Lang) => Promise<string>
}

const LANG_LABELS: Record<Lang, string> = { de: msg('Alemán'), es: msg('Español') }
const NOTE_TYPE_LABELS: Record<string, string> = {
  false_friend: msg('Falso amigo'),
  idiom: msg('Modismo'),
  collocation: msg('Colocación'),
  register: msg('Registro'),
  cultural: msg('Cultural'),
  polysemy: msg('Polisemia'),
}

export function TranslationView({
  result, rawError, loading, saving, savedSessionId, onTranslate, onSave, onEnhance,
}: TranslationViewProps) {
  const { lastTranslationLevel, translationOptions, setTranslationOptions } = useSettingsStore()
  const [text, setText] = useState('')
  const [sourceLang, setSourceLang] = useState<Lang>('de')
  const [targetLang, setTargetLang] = useState<Lang>('es')
  const [level, setLevel] = useState<CEFRLevel>(lastTranslationLevel)
  const [showAlternatives, setShowAlternatives] = useState(false)
  const [preview, setPreview] = useState<{ markdown: string; lang: Lang } | null>(null)
  // Both actions answer in the same place: the last one chosen is shown.
  const [view, setView] = useState<'render' | 'translation'>('translation')
  const renderRequest = useRef(0)
  const { history, push, remove } = useInputHistory('speak-mentor-translation-history')

  const swap = useCallback(() => {
    setSourceLang(targetLang)
    setTargetLang(sourceLang)
  }, [sourceLang, targetLang])

  const handleSubmit = useCallback(() => {
    if (!text.trim()) return
    setShowAlternatives(false)
    setView('translation')
    push(text)
    onTranslate(translationOptions.joinLines ? reflowText(text) : text, sourceLang, targetLang, level)
  }, [text, sourceLang, targetLang, level, onTranslate, push, translationOptions.joinLines])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') handleSubmit()
  }, [handleSubmit])

  const handleSave = useCallback(() => onSave(text, sourceLang, targetLang, level), [text, sourceLang, targetLang, level, onSave])
  const handleRender = useCallback(() => {
    if (!text.trim()) return
    const request = ++renderRequest.current
    const markdown = formatSource(text)
    setPreview({ markdown, lang: sourceLang })
    setView('render')
    void onEnhance?.(markdown, sourceLang).then((enhanced) => {
      if (request === renderRequest.current) setPreview({ markdown: enhanced, lang: sourceLang })
    })
  }, [text, sourceLang, onEnhance])
  useTabContent('translation', Boolean(text.trim() || result || preview))
  const elapsed = useElapsedTimer(loading)
  const opus = translationOptions.engine === 'opus'

  return (
    <div className="space-y-6">
      {/* Lang selector + level */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold">{t('Traducción')}</h2>
          <InputHistory
            history={history}
            onSelect={(entry) => setText(entry)}
            onRemove={remove}
          />
        </div>
        <LevelSelector value={level} onChange={setLevel} />
      </div>

      {/* Source/target language selector */}
      <div className="flex items-center gap-3">
        <div className="flex gap-1">
          {(['de', 'es'] as Lang[]).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => { setSourceLang(l); setTargetLang(l === 'de' ? 'es' : 'de') }}
              className={cn(
                'px-3 py-1.5 text-sm rounded-md font-medium transition-colors',
                sourceLang === l ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-accent'
              )}
            >
              {t(LANG_LABELS[l])}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={swap}
          className="text-muted-foreground hover:text-foreground transition-colors px-2"
          aria-label={t('Invertir idiomas')}
        >
          ⇄
        </button>
        <span className="text-sm text-muted-foreground">→ {t(LANG_LABELS[targetLang])}</span>
      </div>

      {/* Input */}
      <div className="space-y-3">
        <textarea
          className="w-full min-h-[120px] rounded-md border border-input bg-background px-3 py-2 text-sm resize-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          placeholder={t('Escribe en {language}... (Cmd+Enter para traducir)', { language: t(LANG_LABELS[sourceLang]) })}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          aria-label={t('Texto en {language} para traducir', { language: t(LANG_LABELS[sourceLang]) })}
        />
        <div className="flex items-center gap-4 flex-wrap text-sm">
          <label className="flex items-center gap-1.5">
            {t('Traductor')}
            <select
              value={translationOptions.engine ?? 'llm'}
              onChange={(e) => setTranslationOptions({ engine: e.target.value as 'llm' | 'opus' })}
              className="text-xs rounded-md border border-input bg-background px-1.5 py-1"
            >
              <option value="llm">{t('LLM activo')}</option>
              <option value="opus">{t('OPUS-MT (en el navegador, sin LLM)')}</option>
            </select>
          </label>
          {([
            ['joinLines', t('Unir líneas cortadas')],
            ['simplify', t('Simplificar oraciones')],
            ['customize', t('Personalizar instrucciones')],
          ] as const).map(([key, label]) => (
            <label key={key} className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={translationOptions[key]}
                disabled={opus && key !== 'joinLines'}
                onChange={(e) => setTranslationOptions({ [key]: e.target.checked })}
              />
              {label}
            </label>
          ))}
          <SpeakButton text={text} lang={sourceLang} />
        </div>
        <DictateButton
          lang={sourceLang}
          onText={(spoken) => setText((current) => (current ? `${current} ${spoken}` : spoken))}
        />
        {opus && (
          <p className="text-xs text-muted-foreground">
            {t('OPUS-MT no admite instrucciones: simplificar y personalizar necesitan un LLM. Descarga unos 110 MB por dirección la primera vez.')}
          </p>
        )}
        {translationOptions.customize && !opus && (
          <textarea
            className="w-full min-h-[70px] rounded-md border border-input bg-background px-3 py-2 text-sm resize-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            placeholder={t('Ejemplo: usa un tono informal y tutea al lector.')}
            value={translationOptions.instructions}
            onChange={(e) => setTranslationOptions({ instructions: e.target.value })}
            aria-label={t('Instrucciones adicionales')}
          />
        )}
        <div className="flex items-center gap-3 flex-wrap">
          <Button onClick={handleSubmit} disabled={loading || !text.trim()} aria-busy={loading}>
            {loading ? <><Spinner className="mr-2" />{t('Traduciendo...')} {elapsed}s</> : t('Traducir')}
          </Button>
          <Button variant="outline" onClick={handleRender} disabled={!text.trim()}>
            {t('Renderizar')}
          </Button>
          {result && !savedSessionId && (
            <Button variant="outline" onClick={handleSave} disabled={saving}>
              {saving ? <><Spinner className="mr-2" />{t('Guardando...')}</> : t('Guardar')}
            </Button>
          )}
          {savedSessionId && (
            <span className="text-sm text-muted-foreground">{t('✓ Guardado (#{id})', { id: savedSessionId })}</span>
          )}
          <span className="ml-auto text-xs text-muted-foreground">{t('{count} caracteres', { count: text.length })}</span>
        </div>
      </div>

      {/* Rendered text */}
      {view === 'render' && preview && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              {t('Texto renderizado')}
            </p>
            <div className="flex items-center gap-3">
              <button type="button" className="text-xs underline" onClick={() => downloadMarkdown('texto', preview.markdown)}>
                {t('Descargar Markdown')}
              </button>
              <a
                href={`https://translate.google.com/?sl=${sourceLang}&tl=${targetLang}&text=${encodeURIComponent(text)}&op=translate`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-blue-500 hover:text-blue-600 transition-colors flex items-center gap-1"
              >
                {t('Traducir con Google →')}
              </a>
            </div>
          </div>
          <div lang={preview.lang} className="rounded-lg border bg-muted/20 p-4">
            <Markdown className="text-sm">{preview.markdown}</Markdown>
          </div>
        </div>
      )}

      {/* Raw error */}
      {view === 'translation' && rawError && (
        <div className="rounded-md border border-destructive p-4 space-y-2">
          <p className="text-sm text-destructive font-medium">{t('El modelo devolvió JSON inválido')}</p>
          <pre className="text-xs text-muted-foreground overflow-auto max-h-40 whitespace-pre-wrap">{rawError}</pre>
        </div>
      )}

      {/* Result */}
      {view === 'translation' && result && (
        <div className="space-y-4" aria-live="polite" aria-label={t('Resultado de traducción')}>
          {/* Primary translation */}
          <div className="rounded-lg border bg-muted/30 p-5 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('Traducción')}</p>
              <div className="flex items-center gap-3">
                <button type="button" className="text-xs underline" onClick={() => downloadMarkdown('traduccion', result.translation)}>
                  {t('Descargar Markdown')}
                </button>
                <SpeakButton text={result.translation} lang={result.target_lang === 'de' ? 'de' : 'es'} />
              </div>
            </div>
            <Markdown className="text-base">{result.translation}</Markdown>
          </div>

          {/* Alternatives */}
          {result.alternatives && result.alternatives.length > 0 && (
            <div className="rounded-lg border p-4 space-y-3">
              <button
                type="button"
                className="text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-1"
                onClick={() => setShowAlternatives(!showAlternatives)}
              >
                {showAlternatives ? '▼' : '▶'} {t('Alternativas')} ({result.alternatives.length})
              </button>
              {showAlternatives && (
                <div className="space-y-2">
                  {result.alternatives.map((alt, i) => (
                    <div key={i} className="space-y-0.5">
                      <p className="text-sm">{alt.text}</p>
                      <p className="text-xs text-muted-foreground">{alt.register} — {alt.note}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Two column: vocab + grammar */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Vocabulary notes */}
            {result.vocabulary_notes && result.vocabulary_notes.length > 0 && (
              <div className="rounded-lg border p-4 space-y-3">
                <p className="text-sm font-medium">{t('Vocabulario')}</p>
                <div className="space-y-2">
                  {result.vocabulary_notes.map((note, i) => (
                    <div key={i} className="text-sm space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{note.source_term}</span>
                        <span className="text-muted-foreground">→</span>
                        <span>{note.target_term}</span>
                        <span className="text-xs bg-muted px-1.5 py-0.5 rounded">
                          {NOTE_TYPE_LABELS[note.type] ? t(NOTE_TYPE_LABELS[note.type]) : note.type}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">{note.explanation}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Grammar notes */}
            {result.grammar_notes && result.grammar_notes.length > 0 && (
              <div className="rounded-lg border p-4 space-y-3">
                <p className="text-sm font-medium">{t('Gramática')}</p>
                <div className="space-y-2">
                  {result.grammar_notes.map((note, i) => (
                    <div key={i} className="text-sm space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{note.topic}</span>
                        <span className="text-xs bg-muted px-1.5 py-0.5 rounded">{note.level_relevant}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{note.explanation}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Level adaptation note */}
          {result.level_adaptation_notes && (
            <div className="rounded-lg bg-muted/50 p-3">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">{t('Adaptación al nivel')}</p>
              <p className="text-sm text-muted-foreground">{result.level_adaptation_notes}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
