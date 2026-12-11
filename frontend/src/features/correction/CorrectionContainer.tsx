import { DictateButton } from '@/shared/speech/DictateButton'
import { getLanguage, t } from '@/i18n'
import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { toast } from 'sonner'
import { Button } from '@/shared/ui/Button'
import { Spinner } from '@/shared/ui/Spinner'
import { LevelSelector } from '@/shared/ui/LevelSelector'
import { InputHistory } from '@/shared/ui/InputHistory'
import { useInputHistory } from '@/shared/hooks/useInputHistory'
import { useSettingsStore } from '@/stores/settingsStore'
import { useActiveLLMProvider } from '@/shared/llm/hooks'
import { saveSession } from '@/shared/storage'
import { useFaviconProgress } from '@/shared/hooks/useFaviconProgress'
import { ErrorHighlight, ERROR_COLORS_MAP } from './components/ErrorHighlight'
import { ErrorPanel } from './components/ErrorPanel'
import { TipsList } from './components/TipsList'
import { VocabularyPanel } from './components/VocabularyPanel'
import { ExercisesPanel } from './components/ExercisesPanel'
import { OptimalText } from './components/OptimalText'
import { PracticeLinks } from './components/PracticeLinks'
import { errorTypeLabel } from './errorTypes'
import { useCorrectionViewStore } from '@/stores/correctionViewStore'
import { useTabContent } from '@/stores/contentStore'
import { PassStatusBar } from './components/PassStatusBar'
import { useCorrectionPipeline } from './hooks/useCorrectionPipeline'
import type { CEFRLevel, CorrectionPassId } from '@/shared/types'

export function CorrectionContainer() {
  const { lastCorrectionLevel, pipeline } = useSettingsStore()
  const { config } = useActiveLLMProvider()
  const [text, setText] = useState('')
  // The results belong to what was sent, even if the learner is already typing the next text.
  const [submittedText, setSubmittedText] = useState('')
  const [level, setLevel] = useState<CEFRLevel>(lastCorrectionLevel)
  const [activeErrorIdx, setActiveErrorIdx] = useState<number | null>(null)
  const [focusRequest, setFocusRequest] = useState(0)
  // A click in either text brings that error to the front of the list.
  const focusError = useCallback((idx: number) => {
    setActiveErrorIdx(idx)
    setFocusRequest((n) => n + 1)
  }, [])
  const [advanced, setAdvanced] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedSessionId, setSavedSessionId] = useState<number | null>(null)
  const { history, push, remove } = useInputHistory('speak-mentor-correction-history')

  const { view, setView } = useCorrectionViewStore()
  const { state, run, isRunning, activePasses, rerunOptimal, rerunVocabulary, rerunExercises } = useCorrectionPipeline()

  useTabContent('correction', Boolean(text.trim() || submittedText))
  const effectivePasses: CorrectionPassId[] = advanced ? pipeline.passes : ['correction']

  const handleSubmit = useCallback(() => {
    if (!text.trim() || isRunning) return
    setActiveErrorIdx(null)
    setSavedSessionId(null)
    push(text)
    setSubmittedText(text)
    run(text, level, getLanguage(), advanced ? pipeline.passes : ['correction'])
  }, [text, level, isRunning, run, push, advanced, pipeline.passes])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') handleSubmit()
    },
    [handleSubmit],
  )

  const handleRerun = useCallback(
    (pass: CorrectionPassId) => {
      const correctionData = state.correction.data
      if (!correctionData || isRunning) return
      if (pass === 'vocabulary') rerunVocabulary(correctionData, submittedText, level, getLanguage())
      if (pass === 'exercises') rerunExercises(correctionData, level, getLanguage())
    },
    [state.correction.data, submittedText, level, isRunning, rerunVocabulary, rerunExercises],
  )

  const handleSave = useCallback(async () => {
    const correctionData = state.correction.data
    if (!correctionData) return
    setSaving(true)
    try {
      const { session_id } = await saveSession({
        mode: 'correction',
        source_lang: 'de',
        target_lang: 'de',
        level,
        input_text: submittedText,
        output_text: correctionData.corrected,
        raw_llm: JSON.stringify({
          correction: correctionData,
          vocabulary: state.vocabulary.data,
          exercises: state.exercises.data,
          vocabularyHistory: state.vocabularyHistory,
          exercisesHistory: state.exercisesHistory,
          optimal: state.optimal.data,
        }),
        model: config?.model,
        errors: correctionData.errors.map((e) => ({
          type: e.type,
          original: e.original,
          correction: e.correction,
          severity: e.severity,
          explanation: e.explanation,
          rule_reference: e.rule_reference,
        })),
      })
      setSavedSessionId(session_id)
      toast.success(t('Sesión guardada en el historial'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('Error al guardar la sesión'))
    } finally {
      setSaving(false)
    }
  }, [state, submittedText, level, config?.model])

  const correctionResult = state.correction.data

  // Favicon progress: correction 0-50%, vocab 50-75%, exercises 75-100%
  const faviconProgress = useMemo(() => {
    if (!isRunning) return null
    let p = 0
    if (state.correction.status === 'running') p = 10
    if (state.correction.status === 'done') p = 50
    if (state.optimal.status === 'running') p = 52
    if (state.vocabulary.status === 'running') p = 55
    if (state.vocabulary.status === 'done') p = 75
    if (state.exercises.status === 'running') p = 80
    if (state.exercises.status === 'done') p = 100
    return p
  }, [isRunning, state])
  useFaviconProgress('correction', faviconProgress)

  // Bring newly requested exercises into view once they arrive.
  const exercisesEnd = useRef<HTMLDivElement>(null)
  const practising = useRef(false)
  useEffect(() => {
    if (!practising.current || state.exercises.status === 'running') return
    practising.current = false
    exercisesEnd.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' })
  }, [state.exercises.status])

  const practice = correctionResult && (
    <PracticeLinks
      errors={correctionResult.errors}
      busy={isRunning}
      failure={state.exercises.error}
      onPractice={(errors) => {
        practising.current = true
        rerunExercises({ ...correctionResult, errors }, level, getLanguage())
      }}
    />
  )

  return (
    <div className="space-y-6">
      {/* Input */}
      <div className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold">{t('Corrección')}</h2>
            <InputHistory
              history={history}
              onSelect={(entry) => { setText(entry); setActiveErrorIdx(null) }}
              onRemove={remove}
            />
          </div>
          <LevelSelector value={level} onChange={setLevel} />
        </div>
        <textarea
          className="w-full min-h-[140px] rounded-md border border-input bg-background px-3 py-2 text-sm resize-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          placeholder={t('Escribe en alemán... (Cmd+Enter para corregir)')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={2000}
          aria-label={t('Texto en alemán para corregir')}
        />
        <DictateButton
          lang="de"
          onText={(spoken) => setText((current) => (current ? `${current} ${spoken}` : spoken).slice(0, 2000))}
        />
        <div className="flex items-center gap-3 flex-wrap">
          <Button onClick={handleSubmit} disabled={isRunning || !text.trim()} aria-busy={isRunning}>
            {isRunning ? <><Spinner className="mr-2" />{t('Analizando...')}</> : t('Corregir')}
          </Button>
          {state.correction.status === 'done' && !savedSessionId && (
            <Button variant="outline" onClick={handleSave} disabled={saving || isRunning}>
              {saving ? <><Spinner className="mr-2" />{t('Guardando...')}</> : t('Guardar')}
            </Button>
          )}
          {savedSessionId && (
            <span className="text-sm text-muted-foreground">{t('✓ Guardado (#{id})', { id: savedSessionId })}</span>
          )}
          <label className="flex items-center gap-2 cursor-pointer select-none text-sm">
            <div
              role="switch"
              aria-checked={advanced}
              tabIndex={0}
              onClick={() => setAdvanced((a) => !a)}
              onKeyDown={(e) => e.key === ' ' && setAdvanced((a) => !a)}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${advanced ? 'bg-primary' : 'bg-muted-foreground/30'}`}
            >
              <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-lg ring-0 transition-transform ${advanced ? 'translate-x-4' : 'translate-x-0'}`} />
            </div>
            <span className={advanced ? 'text-foreground' : 'text-muted-foreground'}>
              {t('Análisis avanzado')}
            </span>
            {advanced && pipeline.passes.length > 1 && (
              <span className="text-xs text-muted-foreground">
                ({effectivePasses.filter(p => p !== 'correction').map(p => (p === 'vocabulary' ? t('Vocabulario') : t('Ejercicios'))).join(' + ')})
              </span>
            )}
          </label>
          <span className="ml-auto text-xs text-muted-foreground">{text.length}/2000</span>
        </div>
      </div>

      {/* Pipeline status bar — done badges are clickable to re-run */}
      <PassStatusBar
        passes={activePasses}
        states={state as unknown as Record<string, import('./hooks/useCorrectionPipeline').PassState<unknown>>}
        onRerun={handleRerun}
      />

      {/* Correction error */}
      {state.correction.status === 'error' && (
        <div className="rounded-md border border-destructive p-4">
          <p className="text-sm text-destructive font-medium">{t('Error en la corrección')}</p>
          <p className="text-xs text-muted-foreground mt-1">{state.correction.error}</p>
        </div>
      )}

      {/* Pass 1: Correction results */}
      {correctionResult && (
        <div className="space-y-6" aria-live="polite">
          <div className="flex items-center gap-3 text-sm">
            <span className="text-muted-foreground">{t('Nivel detectado:')}</span>
            <span className="font-medium">{correctionResult.level_assessment.detected_level}</span>
            {correctionResult.level_assessment.gap_notes && (
              <span className="text-muted-foreground">— {correctionResult.level_assessment.gap_notes}</span>
            )}
          </div>

          <div className="rounded-lg bg-muted/50 p-4 space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('Texto corregido')}</p>
            <ErrorHighlight
              text={correctionResult.corrected}
              errors={correctionResult.errors}
              field="correction"
              sourceText={submittedText}
              activeErrorIdx={activeErrorIdx}
              onErrorClick={focusError}
            />
          </div>

          <OptimalText
            state={state.optimal}
            selectedLevel={level}
            busy={isRunning}
            onGenerate={() => rerunOptimal(correctionResult, submittedText, level, getLanguage())}
          />

          {correctionResult.errors.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {Array.from(new Set(correctionResult.errors.map((e) => e.type))).map((type) => {
                const colorClass = ERROR_COLORS_MAP[type] ?? 'bg-gray-100'
                const bg = colorClass.split(' ')[0]
                return (
                  <span key={type} className={`text-xs px-2 py-0.5 rounded-full ${bg}`}>
                    {errorTypeLabel(type)}
                  </span>
                )
              })}
            </div>
          )}

          <div className="flex justify-end gap-1" role="group" aria-label={t('Vista de los errores')}>
            {(['cards', 'detailed'] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={view === option}
                onClick={() => setView(option)}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors ${view === option ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-accent'}`}
              >
                {option === 'cards' ? `▦ ${t('Tarjetas')}` : `☰ ${t('Detallada')}`}
              </button>
            ))}
          </div>

          <div className={view === 'cards' ? 'space-y-4' : 'grid grid-cols-1 lg:grid-cols-2 gap-6'}>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t('Original con errores')}</p>
              <div className="rounded-lg border p-4">
                <ErrorHighlight
                  text={submittedText}
                  errors={correctionResult.errors}
                  activeErrorIdx={activeErrorIdx}
                  onErrorClick={focusError}
                />
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                {t('Errores')} ({correctionResult.summary.error_count})
              </p>
              <ErrorPanel
                errors={correctionResult.errors}
                activeIdx={activeErrorIdx}
                onSelect={setActiveErrorIdx}
                layout={view}
                level={level}
                focusRequest={focusRequest}
              />
            </div>
          </div>

          <div className="rounded-lg border p-4">
            <TipsList tips={correctionResult.tips} mainFocus={correctionResult.summary.main_focus} />
          </div>

          {practice}
        </div>
      )}

      {/* Pass 2: Vocabulary — all accumulated runs */}
      {(state.vocabulary.status === 'running' || state.vocabularyHistory.length > 0) && (
        <div className="space-y-4">
          {state.vocabularyHistory.map((result, i) => (
            <div key={i} className="rounded-lg border p-4 space-y-4">
              {state.vocabularyHistory.length > 1 && (
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('Vocabulario — generación {n}', { n: i + 1 })}
                </p>
              )}
              <VocabularyPanel cards={result.vocab_cards} />
            </div>
          ))}
          {state.vocabulary.status === 'running' && (
            <div className="rounded-lg border p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner className="h-4 w-4" /> {t('Analizando vocabulario...')}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pass 3: Exercises — all accumulated runs */}
      {(state.exercises.status === 'running' || state.exercisesHistory.length > 0) && (
        <div className="space-y-4">
          {state.exercisesHistory.map((result, i) => (
            <div key={i} className="rounded-lg border p-4 space-y-4">
              {state.exercisesHistory.length > 1 && (
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {t('Ejercicios — generación {n}', { n: i + 1 })}
                </p>
              )}
              <ExercisesPanel
                exercises={result.exercises}
                studyAdvice={result.study_advice}
              />
            </div>
          ))}
          {state.exercises.status === 'running' && (
            <div className="rounded-lg border p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner className="h-4 w-4" /> {t('Generando ejercicios...')}
              </div>
            </div>
          )}
          {state.exercisesHistory.length > 0 && state.exercises.status !== 'running' && practice}
          <div ref={exercisesEnd} />
        </div>
      )}
    </div>
  )
}
