import { t } from '@/i18n'
import { useState, useCallback } from 'react'
import { toast } from 'sonner'
import { useSettingsStore } from '@/stores/settingsStore'
import { buildPrompt } from '@/shared/ollama/promptBuilder'
import { useActiveLLMProvider } from '@/shared/llm/hooks'
import { PROVIDER_LABELS } from '@/shared/llm/registry'
import type { CEFRLevel, Lang, CorrectionPassId } from '@/shared/types'
import { CorrectionResponseSchema } from '@/shared/ollama/schemas'
import { z } from 'zod'

const VerbInfoSchema = z.object({
  infinitiv: z.string().optional(),
  partizip_II: z.string().optional(),
  präteritum_3sg: z.string().optional(),
  auxiliary: z.enum(['haben', 'sein']).optional(),
  separable: z.boolean().optional(),
  prefix: z.string().nullable().optional(),
  strong: z.boolean().optional(),
  vowel_change: z.string().nullable().optional(),
}).nullable().optional()

const NounInfoSchema = z.object({
  article: z.enum(['der', 'die', 'das']).optional(),
  plural: z.string().optional(),
  genitive_sg: z.string().optional(),
}).nullable().optional()

const AdjInfoSchema = z.object({
  comparative: z.string().optional(),
  superlative: z.string().optional(),
  strong_nom: z.object({ mask: z.string(), fem: z.string(), neut: z.string() }).optional(),
}).nullable().optional()

const GrammarSchema = z.object({
  verb_info: VerbInfoSchema,
  noun_info: NounInfoSchema,
  adjective_info: AdjInfoSchema,
}).nullable().optional()

const VocabCardSchema = z.object({
  word: z.string(),
  part_of_speech: z.string(),
  translation: z.string(),
  grammar: GrammarSchema,
  collocation: z.string().optional(),
  tip: z.string().optional(),
})

const VocabularyResponseSchema = z.object({
  vocab_cards: z.array(VocabCardSchema),
  summary: z.object({ word_count: z.number(), focus_areas: z.array(z.string()) }).optional(),
})

const ExerciseSchema = z.object({
  id: z.number(),
  type: z.string(),
  targets_error_type: z.string(),
  instruction: z.string(),
  prompt: z.string(),
  options: z.array(z.string()).nullable().optional(),
  answer: z.string(),
  answer_explanation: z.string(),
  rule_reference: z.string().optional(),
}).transform((ex) => {
  // Guarantee the answer is always present in options
  if (ex.options && ex.options.length > 0 && !ex.options.includes(ex.answer)) {
    return { ...ex, options: [...ex.options.slice(0, 3), ex.answer] }
  }
  return ex
})

const ExercisesResponseSchema = z.object({
  exercises: z.array(ExerciseSchema),
  study_advice: z.string().optional(),
})

const OptimalResponseSchema = z.object({
  text: z.string().min(1),
  notes: z.array(z.string()).default([]),
})

export type OptimalResult = z.infer<typeof OptimalResponseSchema> & { level: CEFRLevel }
export type VocabCard = z.infer<typeof VocabCardSchema>
export type Exercise = z.infer<typeof ExerciseSchema>
export type CorrectionResult = z.infer<typeof CorrectionResponseSchema>
export type VocabularyResult = z.infer<typeof VocabularyResponseSchema>
export type ExercisesResult = z.infer<typeof ExercisesResponseSchema>

export type PassStatus = 'idle' | 'running' | 'done' | 'error'

export interface PassState<T> {
  status: PassStatus
  data: T | null
  error: string | null
  elapsedMs: number | null
}

// Vocabulary and exercises accumulate across re-runs
export interface PipelineState {
  correction: PassState<CorrectionResult>
  optimal: PassState<OptimalResult>
  vocabulary: PassState<VocabularyResult>
  vocabularyHistory: VocabularyResult[]
  exercises: PassState<ExercisesResult>
  exercisesHistory: ExercisesResult[]
}

const initialPass = <T>(): PassState<T> => ({
  status: 'idle',
  data: null,
  error: null,
  elapsedMs: null,
})

const initialState = (): PipelineState => ({
  correction: initialPass(),
  optimal: initialPass(),
  vocabulary: initialPass(),
  vocabularyHistory: [],
  exercises: initialPass(),
  exercisesHistory: [],
})

export function useCorrectionPipeline() {
  const { modelParams, prompts, pipeline } = useSettingsStore()
  const { provider, locked } = useActiveLLMProvider()
  const [state, setState] = useState<PipelineState>(initialState())

  const updatePass = useCallback(
    <K extends 'correction' | 'optimal' | 'vocabulary' | 'exercises'>(
      pass: K,
      update: Partial<PassState<PipelineState[K]['data']>>,
    ) => {
      setState((prev) => ({
        ...prev,
        [pass]: { ...prev[pass], ...update },
      }))
    },
    [],
  )

  const reset = useCallback(() => setState(initialState()), [])

  // ── Re-run a single optional pass ────────────────────────────────────────
  const rerunVocabulary = useCallback(
    async (correctionData: CorrectionResult, text: string, level: CEFRLevel, explanationLang: Lang = 'es') => {
      updatePass('vocabulary', { status: 'running', error: null })
      const t = Date.now()
      try {
        const built = buildPrompt({
          mode: 'vocabulary',
          originalText: text,
          correctedText: correctionData.corrected,
          level,
          explanationLang,
          systemOverride: prompts.vocabularySystem,
          modelParams,
        })
        const rawStr = await provider!.chat(built)
        const data = VocabularyResponseSchema.parse(JSON.parse(rawStr))
        setState((prev) => ({
          ...prev,
          vocabulary: { status: 'done', data, error: null, elapsedMs: Date.now() - t },
          vocabularyHistory: [...prev.vocabularyHistory, data],
        }))
      } catch (err) {
        updatePass('vocabulary', {
          status: 'error',
          error: err instanceof Error ? err.message : String(err),
          elapsedMs: Date.now() - t,
        })
      }
    },
    [provider, modelParams, prompts, updatePass],
  )

  const rerunExercises = useCallback(
    async (correctionData: CorrectionResult, level: CEFRLevel, explanationLang: Lang = 'es') => {
      if (correctionData.errors.length === 0) return
      updatePass('exercises', { status: 'running', error: null })
      const t = Date.now()
      try {
        const errorsForPrompt = correctionData.errors.map((e) => ({
          type: e.type,
          original: e.original,
          correction: e.correction,
          explanation: e.explanation,
        }))
        const built = buildPrompt({
          mode: 'exercises',
          correctedText: correctionData.corrected,
          errors: errorsForPrompt,
          level,
          explanationLang,
          systemOverride: prompts.exercisesSystem,
          modelParams,
        })
        const rawStr = await provider!.chat(built)
        const data = ExercisesResponseSchema.parse(JSON.parse(rawStr))
        setState((prev) => ({
          ...prev,
          exercises: { status: 'done', data, error: null, elapsedMs: Date.now() - t },
          exercisesHistory: [...prev.exercisesHistory, data],
        }))
      } catch (err) {
        updatePass('exercises', {
          status: 'error',
          error: err instanceof Error ? err.message : String(err),
          elapsedMs: Date.now() - t,
        })
      }
    },
    [provider, modelParams, prompts, updatePass],
  )

  const rerunOptimal = useCallback(
    async (correctionData: CorrectionResult, originalText: string, level: CEFRLevel, explanationLang: Lang = 'es') => {
      updatePass('optimal', { status: 'running', data: null, error: null })
      const t = Date.now()
      try {
        const built = buildPrompt({
          mode: 'optimal',
          originalText,
          correctedText: correctionData.corrected,
          level,
          explanationLang,
          modelParams,
        })
        const data = OptimalResponseSchema.parse(JSON.parse(await provider!.chat(built)))
        updatePass('optimal', { status: 'done', data: { ...data, level }, elapsedMs: Date.now() - t })
      } catch (err) {
        updatePass('optimal', {
          status: 'error',
          error: err instanceof Error ? err.message : String(err),
          elapsedMs: Date.now() - t,
        })
      }
    },
    [provider, modelParams, updatePass],
  )

  // ── Full pipeline run ─────────────────────────────────────────────────────
  const run = useCallback(
    async (text: string, level: CEFRLevel, explanationLang: Lang = 'es', passesOverride?: CorrectionPassId[]) => {
      if (!provider) {
        toast.error(
          locked
            ? t('{name} está bloqueado o sin configurar: introduce la clave maestra en Configuración → Conexión y almacenamiento.', { name: PROVIDER_LABELS[locked] })
            : t('Configura un proveedor de LLM en Configuración → Conexión y almacenamiento.'),
        )
        return
      }
      setState(initialState())
      const passes = passesOverride ?? pipeline.passes

      // ── PASS 1: Correction (always runs) ──────────────────────────
      updatePass('correction', { status: 'running' })
      const t0 = Date.now()
      let correctionData: CorrectionResult | null = null

      try {
        const built = buildPrompt({
          mode: 'correction',
          text,
          level,
          explanationLang,
          systemOverride: prompts.correctionSystem,
          modelParams,
        })
        const rawStr = await provider!.chat(built)
        correctionData = CorrectionResponseSchema.parse(JSON.parse(rawStr))
        updatePass('correction', {
          status: 'done',
          data: correctionData,
          elapsedMs: Date.now() - t0,
        })
      } catch (err) {
        updatePass('correction', {
          status: 'error',
          error: err instanceof Error ? err.message : String(err),
          elapsedMs: Date.now() - t0,
        })
        return
      }

      // ── PASS 1.5: Verification ────────────────────────────────────
      try {
        const verifyBuilt = buildPrompt({ mode: 'verification', correctedText: correctionData.corrected, modelParams })
        const verifyRaw = await provider!.chat(verifyBuilt)
        const verifyResult = JSON.parse(verifyRaw) as { ok: boolean; fixed: string | null }
        if (!verifyResult.ok && verifyResult.fixed) {
          correctionData = { ...correctionData, corrected: verifyResult.fixed }
          updatePass('correction', { data: correctionData })
        }
      } catch {
        // best-effort — don't abort
      }

      // ── Optimal text for the selected level (always) ──────────────
      await rerunOptimal(correctionData, text, level, explanationLang)

      // ── PASS 2: Vocabulary ────────────────────────────────────────
      if (passes.includes('vocabulary') && correctionData) {
        await rerunVocabulary(correctionData, text, level, explanationLang)
      }

      // ── PASS 3: Exercises ─────────────────────────────────────────
      if (passes.includes('exercises') && correctionData && correctionData.errors.length > 0) {
        await rerunExercises(correctionData, level, explanationLang)
      }
    },
    [provider, locked, modelParams, prompts, pipeline, updatePass, rerunOptimal, rerunVocabulary, rerunExercises],
  )

  const isRunning =
    state.correction.status === 'running' ||
    state.optimal.status === 'running' ||
    state.vocabulary.status === 'running' ||
    state.exercises.status === 'running'

  const activePasses = pipeline.passes as CorrectionPassId[]

  return { state, run, reset, isRunning, activePasses, rerunOptimal, rerunVocabulary, rerunExercises }
}
