import { msg, t } from '@/i18n'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { useSettingsStore, DEFAULT_MODEL_PARAMS } from '@/stores/settingsStore'
import { Button } from '@/shared/ui/Button'
import { OllamaConnectionForm } from './components/OllamaConnectionForm'
import { BrowserModelsSection } from './components/BrowserModelsSection'
import { ConnectionsSection } from './components/ConnectionsSection'
import { RemoteProviderSection } from './components/RemoteProviderSection'
import { StorageSettings } from './components/StorageSettings'
import { MasterPasswordSection } from '@/components/MasterPassword'
import { PROVIDER_LABELS } from '@/shared/llm/registry'
import type { LLMProviderId } from '@/shared/llm/types'
import type { ModelParams, CorrectionPassId } from '@/shared/types'

type SettingsTab = 'connection' | 'params' | 'pipeline' | 'prompts' | 'terminal'

const TAB_LABELS: Record<SettingsTab, string> = {
  connection: msg('Conexión y almacenamiento'),
  params: msg('Parámetros'),
  pipeline: msg('Pipeline'),
  prompts: 'Prompts',
  terminal: msg('Terminal'),
}

const PASS_INFO: Record<CorrectionPassId, { label: string; description: string }> = {
  correction: {
    label: msg('Corrección gramatical'),
    description: msg('Detecta y explica errores en el texto. Siempre activo.'),
  },
  vocabulary: {
    label: msg('Vocabulario enriquecido'),
    description: msg('Genera fichas de vocabulario con info gramatical completa (género, plural, conjugación irregular, verbos separables).'),
  },
  exercises: {
    label: msg('Ejercicios personalizados'),
    description: msg('Crea ~10 ejercicios dirigidos exactamente a los tipos de errores encontrados en el texto.'),
  },
}

const inputClass =
  'w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

export function SettingsView({ connectionRequest = 0 }: { connectionRequest?: number }) {
  const { modelParams, setModelParams, prompts, setPrompts, resetPrompts, pipeline, setPipeline } =
    useSettingsStore()
  const activeProvider = useSettingsStore((s) => s.activeProvider)
  const setActiveProvider = useSettingsStore((s) => s.setActiveProvider)
  const [tab, setTab] = useState<SettingsTab>('connection')

  useEffect(() => {
    if (connectionRequest > 0) setTab('connection')
  }, [connectionRequest])

  // ── Params form ────────────────────────────────────────────────────────────
  const { register: regParams, handleSubmit: handleParams } = useForm<ModelParams>({
    defaultValues: modelParams,
  })

  const onSaveParams = (data: ModelParams) => {
    setModelParams({
      temperature: Number(data.temperature),
      top_p: Number(data.top_p),
      num_ctx: Number(data.num_ctx),
      timeout: Number(data.timeout),
    })
    toast.success(t('Parámetros guardados'))
  }

  // ── Prompts ────────────────────────────────────────────────────────────────
  type PromptTabId = 'correction' | 'translation' | 'vocabulary' | 'exercises'
  const [promptTab, setPromptTab] = useState<PromptTabId>('correction')
  const [drafts, setDrafts] = useState({
    correction: prompts.correctionSystem,
    translation: prompts.translationSystem,
    vocabulary: prompts.vocabularySystem,
    exercises: prompts.exercisesSystem,
  })

  const setDraft = (tab: PromptTabId, value: string) =>
    setDrafts((d) => ({ ...d, [tab]: value }))

  const PROMPT_TAB_LABELS: Record<PromptTabId, string> = {
    correction: msg('Corrección'),
    translation: msg('Traducción'),
    vocabulary: msg('Vocabulario'),
    exercises: msg('Ejercicios'),
  }

  const PROMPT_TAB_VARS: Record<PromptTabId, string> = {
    correction: '{{LEVEL}}, {{EXPLANATION_LANG}}, {{EXPLANATION_LANG_FULL}}',
    translation: '{{LEVEL}}, {{SOURCE_LANG}}, {{TARGET_LANG}}, {{EXPLANATION_LANG}}, {{EXPLANATION_LANG_FULL}}',
    vocabulary: '{{LEVEL}}, {{EXPLANATION_LANG}}, {{EXPLANATION_LANG_FULL}}',
    exercises: '{{LEVEL}}, {{EXPLANATION_LANG}}, {{EXPLANATION_LANG_FULL}}',
  }

  const onSavePrompts = () => {
    setPrompts({
      correctionSystem: drafts.correction,
      translationSystem: drafts.translation,
      vocabularySystem: drafts.vocabulary,
      exercisesSystem: drafts.exercises,
    })
    toast.success(t('Prompts guardados'))
  }

  const onResetPrompts = () => {
    resetPrompts()
    const defaults = useSettingsStore.getState().prompts
    setDrafts({
      correction: defaults.correctionSystem,
      translation: defaults.translationSystem,
      vocabulary: defaults.vocabularySystem,
      exercises: defaults.exercisesSystem,
    })
    toast.success(t('Prompts restablecidos'))
  }

  return (
    <div className="max-w-2xl space-y-6">
      <h2 className="text-lg font-semibold">{t('Configuración')}</h2>

      {/* Tab selector */}
      <div className="flex gap-1 border-b pb-0">
        {(Object.keys(TAB_LABELS) as SettingsTab[]).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              tab === id
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {t(TAB_LABELS[id])}
          </button>
        ))}
      </div>

      {/* ── Connection ──────────────────────────────────────────────────────── */}
      {tab === 'connection' && (
        <div className="space-y-5">
          <MasterPasswordSection />

          <h3 className="text-sm font-semibold">{t('Modelo de IA')}</h3>
          <div className="space-y-1">
            <label className="text-sm font-medium" htmlFor="provider-select">{t('Proveedor')}</label>
            <select
              id="provider-select"
              className={inputClass}
              value={activeProvider}
              onChange={(e) => setActiveProvider(e.target.value as LLMProviderId)}
            >
              <option value="ollama">{PROVIDER_LABELS.ollama}</option>
              <option value="anthropic">{PROVIDER_LABELS.anthropic}</option>
              <option value="gemini">{PROVIDER_LABELS.gemini}</option>
              <option value="openai">{PROVIDER_LABELS.openai}</option>
              <option value="compatible">{PROVIDER_LABELS.compatible}</option>
              <option value="browser">{PROVIDER_LABELS.browser}</option>
            </select>
            <p className="text-xs text-muted-foreground">
              {t('Ollama corre localmente sin credenciales. Anthropic, Gemini y OpenAI funcionan directo desde el navegador (la API key se cifra con la clave maestra) o con el modelo del backend.')}
            </p>
          </div>

          {activeProvider === 'ollama' && <OllamaConnectionForm />}
          {activeProvider === 'compatible' && <ConnectionsSection />}
          {activeProvider === 'browser' && <BrowserModelsSection />}
          {activeProvider !== 'ollama' && activeProvider !== 'compatible' && activeProvider !== 'browser' && (
            <RemoteProviderSection
              key={activeProvider}
              providerId={activeProvider}
              label={PROVIDER_LABELS[activeProvider]}
            />
          )}

          <div className="border-t pt-5 space-y-3">
            <h3 className="text-sm font-semibold">{t('Almacenamiento')}</h3>
            <StorageSettings />
          </div>
        </div>
      )}

      {/* ── Model params ────────────────────────────────────────────────────── */}
      {tab === 'params' && (
        <form onSubmit={handleParams(onSaveParams)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-sm font-medium" htmlFor="temperature">
                Temperature
              </label>
              <p className="text-xs text-muted-foreground">{t('0 = determinístico · 1 = creativo')}</p>
              <input
                id="temperature"
                type="number"
                step="0.05"
                min="0"
                max="1"
                className={inputClass}
                {...regParams('temperature', { required: true, valueAsNumber: true })}
              />
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium" htmlFor="top_p">Top P</label>
              <p className="text-xs text-muted-foreground">{t('Diversidad del muestreo')}</p>
              <input
                id="top_p"
                type="number"
                step="0.05"
                min="0"
                max="1"
                className={inputClass}
                {...regParams('top_p', { required: true, valueAsNumber: true })}
              />
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium" htmlFor="num_ctx">{t('Contexto (tokens)')}</label>
              <p className="text-xs text-muted-foreground">{t('Ventana de contexto del modelo')}</p>
              <input
                id="num_ctx"
                type="number"
                step="512"
                min="512"
                className={inputClass}
                {...regParams('num_ctx', { required: true, valueAsNumber: true })}
              />
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium" htmlFor="timeout">
                {t('Timeout (segundos)')}
              </label>
              <p className="text-xs text-muted-foreground">{t('Tiempo máximo de espera')}</p>
              <input
                id="timeout"
                type="number"
                step="30"
                min="30"
                className={inputClass}
                defaultValue={modelParams.timeout / 1000}
                {...regParams('timeout', {
                  required: true,
                  valueAsNumber: true,
                  setValueAs: (v) => Number(v) * 1000,
                })}
              />
            </div>
          </div>

          <div className="flex gap-3">
            <Button type="submit">{t('Guardar')}</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setModelParams(DEFAULT_MODEL_PARAMS)
                toast.success(t('Parámetros restablecidos'))
              }}
            >
              {t('Restablecer')}
            </Button>
          </div>
        </form>
      )}

      {/* ── Pipeline ────────────────────────────────────────────────────────── */}
      {tab === 'pipeline' && (
        <div className="space-y-6">
          <div>
            <h3 className="text-sm font-medium mb-1">{t('Pasadas de análisis')}</h3>
            <p className="text-xs text-muted-foreground">
              {t('Cada pasada lanza un prompt separado. Los resultados aparecen en tiempo real a medida que se completan. La corrección siempre es la primera pasada.')}
            </p>
          </div>
          <div className="space-y-3">
            {(['correction', 'vocabulary', 'exercises'] as CorrectionPassId[]).map((passId) => {
              const info = PASS_INFO[passId]
              const isCore = passId === 'correction'
              const isActive = pipeline.passes.includes(passId)
              return (
                <div
                  key={passId}
                  className="flex items-start gap-4 rounded-lg border p-4 bg-card"
                >
                  <input
                    type="checkbox"
                    id={`pass-${passId}`}
                    checked={isActive}
                    disabled={isCore}
                    onChange={(e) => {
                      if (isCore) return
                      const next = e.target.checked
                        ? [...pipeline.passes, passId]
                        : pipeline.passes.filter((p) => p !== passId)
                      setPipeline({ passes: next })
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-border"
                    aria-label={t(info.label)}
                  />
                  <label htmlFor={`pass-${passId}`} className="space-y-0.5 cursor-pointer flex-1">
                    <p className="text-sm font-medium">
                      {t(info.label)}
                      {isCore && (
                        <span className="ml-2 text-xs text-muted-foreground">{t('(siempre activo)')}</span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">{t(info.description)}</p>
                  </label>
                </div>
              )
            })}
          </div>
          <div className="rounded-md bg-muted px-4 py-3 text-xs text-muted-foreground space-y-1">
            <p>⏱ {t('Cada pasada adicional agrega ~30-90s dependiendo del modelo y el texto.')}</p>
            <p>{t('El vocabulario usa el texto corregido como entrada.')}</p>
            <p>{t('Los ejercicios solo se generan si hubo errores en la corrección.')}</p>
          </div>
        </div>
      )}

      {/* ── Terminal ────────────────────────────────────────────────────────── */}
      {tab === 'terminal' && (
        <div className="space-y-6">
          <p className="text-sm text-muted-foreground">
            {t('Ollama debe iniciarse con OLLAMA_ORIGINS=* para permitir peticiones desde el navegador. Usa el script incluido para la detección automática de hardware.')}
          </p>

          {/* Script recomendado */}
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-2">
            <p className="text-sm font-semibold">{t('Script recomendado (auto-detecta hardware)')}</p>
            <pre className="text-xs bg-muted rounded-md px-3 py-2 overflow-x-auto select-all">./start-ollama.sh</pre>
            <p className="text-xs text-muted-foreground">{t('Detecta Apple Silicon / NVIDIA / CPU e inicia Ollama con los flags óptimos para tu hardware. Incluido en la raíz del proyecto.')}</p>
          </div>

          {/* Comandos por OS */}
          {([
            {
              os: 'macOS — Apple Silicon (M1/M2/M3/M4)',
              kill: `# ${t('Detener la CLI y la app del menú')}\n` + 'pkill -f "ollama serve" 2>/dev/null || true\nosascript -e \'quit app "Ollama"\' 2>/dev/null || true\npkill -x "Ollama" 2>/dev/null || true',
              runBasic: 'OLLAMA_HOST=0.0.0.0:11434 OLLAMA_ORIGINS="*" ollama serve',
              runFull: `# ${t('Para Mac con {ram} GB de RAM', { ram: '16-32' })}\n` + 'OLLAMA_HOST=0.0.0.0:11434 \\\nOLLAMA_ORIGINS="*" \\\nOLLAMA_KEEP_ALIVE=-1 \\\nOLLAMA_NUM_PARALLEL=2 \\\nOLLAMA_MAX_LOADED_MODELS=2 \\\nOLLAMA_FLASH_ATTENTION=1 \\\nOLLAMA_KV_CACHE_TYPE=q8_0 \\\nollama serve\n\n' + `# ${t('Para Mac con {ram} GB de RAM', { ram: 64 })}\n` + 'OLLAMA_HOST=0.0.0.0:11434 \\\nOLLAMA_ORIGINS="*" \\\nOLLAMA_KEEP_ALIVE=-1 \\\nOLLAMA_NUM_PARALLEL=2 \\\nOLLAMA_MAX_LOADED_MODELS=3 \\\nOLLAMA_FLASH_ATTENTION=1 \\\nOLLAMA_KV_CACHE_TYPE=q8_0 \\\nollama serve',
            },
            {
              os: 'macOS — Intel / Linux',
              kill: 'pkill -f ollama 2>/dev/null || true',
              runBasic: 'OLLAMA_HOST=0.0.0.0:11434 OLLAMA_ORIGINS="*" ollama serve',
              runFull: 'OLLAMA_HOST=0.0.0.0:11434 \\\nOLLAMA_ORIGINS="*" \\\nOLLAMA_KEEP_ALIVE=-1 \\\nOLLAMA_NUM_PARALLEL=1 \\\nollama serve',
            },
            {
              os: 'Windows (PowerShell)',
              kill: 'Stop-Process -Name "ollama" -Force -ErrorAction SilentlyContinue',
              runBasic: '$env:OLLAMA_HOST="0.0.0.0:11434"; $env:OLLAMA_ORIGINS="*"; ollama serve',
              runFull: '$env:OLLAMA_HOST="0.0.0.0:11434"\n$env:OLLAMA_ORIGINS="*"\n$env:OLLAMA_KEEP_ALIVE="-1"\n$env:OLLAMA_FLASH_ATTENTION="1"\n$env:OLLAMA_KV_CACHE_TYPE="q8_0"\n$env:OLLAMA_NUM_PARALLEL="2"\n$env:OLLAMA_MAX_LOADED_MODELS="2"\nollama serve',
            },
            {
              os: 'Windows (CMD)',
              kill: 'taskkill /F /IM ollama.exe 2>nul',
              runBasic: 'set OLLAMA_HOST=0.0.0.0:11434 && set OLLAMA_ORIGINS=* && ollama serve',
              runFull: 'set OLLAMA_HOST=0.0.0.0:11434 && set OLLAMA_ORIGINS=* && set OLLAMA_KEEP_ALIVE=-1 && set OLLAMA_FLASH_ATTENTION=1 && set OLLAMA_KV_CACHE_TYPE=q8_0 && set OLLAMA_NUM_PARALLEL=2 && set OLLAMA_MAX_LOADED_MODELS=2 && ollama serve',
            },
          ] as const).map(({ os, kill, runBasic, runFull }) => (
            <div key={os} className="rounded-lg border p-4 space-y-3">
              <p className="text-sm font-semibold">{os}</p>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium">1. {t('Detener instancia previa')}</p>
                <pre className="text-xs bg-muted rounded-md px-3 py-2 overflow-x-auto select-all">{kill}</pre>
                <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium">2. {t('Mínimo (solo CORS)')}</p>
                <pre className="text-xs bg-muted rounded-md px-3 py-2 overflow-x-auto select-all">{runBasic}</pre>
                <p className="text-xs text-muted-foreground uppercase tracking-wide font-medium">3. {t('Recomendado (rendimiento óptimo)')}</p>
                <pre className="text-xs bg-muted rounded-md px-3 py-2 overflow-x-auto select-all">{runFull}</pre>
              </div>
            </div>
          ))}

          {/* Benchmark results */}
          <div className="rounded-lg border p-4 space-y-3">
            <p className="text-sm font-semibold">{t('Resultados de benchmark (translategemma:12b, M1 Max 64 GB)')}</p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-3 py-2 text-left font-semibold">{t('Configuración')}</th>
                    <th className="px-3 py-2 text-right font-semibold">Decode t/s</th>
                    <th className="px-3 py-2 text-right font-semibold">Prefill t/s</th>
                    <th className="px-3 py-2 text-right font-semibold">{t('Tiempo total')}</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  {([
                    ['Baseline (q8_0, ctx=4096)', '25.1', '74.2', '11.2s'],
                    ['+ GPU_LAYERS=99, MAX_LOADED=2', '24.5', '89.9', '12.6s'],
                    ['KV cache q4_0', '25.1', '76.1', '13.5s'],
                    [`num_ctx=2048 ⭐ ${t('mejor total')}`, '25.2', '163.5', '9.2s'],
                    ['num_ctx=8192', '24.6', '74.9', '11.3s'],
                    ['temperature=0 (greedy)', '24.3', '82.2', '11.4s'],
                    ['NUM_PARALLEL=4, MAX_LOADED=3', '24.5', '83.1', '12.5s'],
                  ] as [string, string, string, string][]).map(([config, decode, prefill, total], i) => (
                    <tr key={i} className={`border-b last:border-0 ${config.includes('⭐') ? 'bg-primary/5 font-semibold' : 'hover:bg-muted/30'}`}>
                      <td className="px-3 py-1.5 font-sans">{config}</td>
                      <td className="px-3 py-1.5 text-right">{decode}</td>
                      <td className="px-3 py-1.5 text-right">{prefill}</td>
                      <td className="px-3 py-1.5 text-right">{total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-1 text-xs text-muted-foreground bg-muted/50 rounded-md px-3 py-2">
              <p><strong>{t('Conclusión')}:</strong> {t('la velocidad de decode (~25 t/s) depende del hardware: el modelo Q4_K_M es el cuello de botella real.')}</p>
              <p>{t('La mayor palanca es num_ctx: ctx=2048 da 2.2× más prefill y ahorra ~2s por llamada.')}</p>
              <p>{t('OLLAMA_MAX_LOADED_MODELS evita recargas cuando el pipeline alterna entre modelos.')}</p>
              <p>{t('Ollama 0.19+ (backend MLX) reporta +93% decode en Apple Silicon respecto a versiones anteriores.')}</p>
            </div>
          </div>

          {/* Variables de entorno */}
          <div className="rounded-lg border p-4 space-y-3">
            <p className="text-sm font-semibold">{t('Variables de entorno — referencia')}</p>
            <div className="space-y-2 text-xs">
              {([
                { name: 'OLLAMA_ORIGINS', value: '"*"', desc: msg('CORS — permite peticiones desde el navegador (obligatorio)') },
                { name: 'OLLAMA_KEEP_ALIVE', value: '-1', desc: msg('Mantiene el modelo en VRAM indefinidamente. Evita recargas entre passes del pipeline') },
                { name: 'OLLAMA_KV_CACHE_TYPE', value: 'q8_0', desc: msg('50% menos VRAM con mínima pérdida de calidad. Requiere Flash Attention') },
                { name: 'OLLAMA_FLASH_ATTENTION', value: '1', desc: msg('Flash Attention: prefill más rápido y menor uso de memoria (Apple Silicon, NVIDIA Pascal+, AMD ROCm)') },
                { name: 'OLLAMA_NUM_PARALLEL', value: '2', desc: msg('Requests concurrentes al mismo modelo sin descargarlo. Usar 1 con 16 GB RAM') },
                { name: 'OLLAMA_MAX_LOADED_MODELS', value: '2-3', desc: msg('Modelos simultáneos en VRAM. 2 con 32 GB, 3 con 64 GB. Evita recargas en pipelines multi-modelo') },
              ] as { name: string; value: string; desc: string }[]).map(({ name, value, desc }) => (
                <div key={name} className="grid grid-cols-[auto_auto_1fr] gap-x-3 items-start py-0.5">
                  <code className="bg-muted px-1.5 py-0.5 rounded font-mono text-foreground whitespace-nowrap">{name}</code>
                  <code className="bg-primary/10 px-1.5 py-0.5 rounded font-mono text-primary whitespace-nowrap">{value}</code>
                  <span className="text-muted-foreground pt-0.5">{t(desc)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Verificar */}
          <div className="rounded-lg bg-muted/50 p-4 space-y-2">
            <p className="text-sm font-medium">{t('Verificar que funciona')}</p>
            <div className="space-y-1">
              <pre className="text-xs text-muted-foreground overflow-x-auto select-all">curl http://localhost:11434/api/tags</pre>
              <pre className="text-xs text-muted-foreground overflow-x-auto select-all">curl http://localhost:11434/api/ps</pre>
            </div>
            <p className="text-xs text-muted-foreground">{t('/api/tags lista los modelos instalados · /api/ps muestra el modelo cargado ahora en VRAM.')}</p>
          </div>

          <div className="border-t pt-4 flex items-center gap-2 text-sm text-muted-foreground">
            <span>{t('Código fuente:')}</span>
            <a
              href="https://github.com/patchamama/speak-mentor"
              target="_blank"
              rel="noopener noreferrer"
              className="text-foreground hover:underline font-medium"
            >
              github.com/patchamama/speak-mentor
            </a>
          </div>
        </div>
      )}

      {/* ── Prompts ─────────────────────────────────────────────────────────── */}
      {tab === 'prompts' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1">
            {(Object.keys(PROMPT_TAB_LABELS) as PromptTabId[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPromptTab(p)}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                  promptTab === p ? 'bg-muted font-medium' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t(PROMPT_TAB_LABELS[p])}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">
              {t('Variables disponibles:')} <code className="bg-muted px-1 rounded">{PROMPT_TAB_VARS[promptTab]}</code>
            </p>
            <textarea
              key={promptTab}
              className="w-full min-h-[360px] rounded-md border border-input bg-background px-3 py-2 text-xs font-mono resize-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={drafts[promptTab]}
              onChange={(e) => setDraft(promptTab, e.target.value)}
              spellCheck={false}
              aria-label={t('Prompt de {name}', { name: t(PROMPT_TAB_LABELS[promptTab]) })}
            />
          </div>

          <div className="flex gap-3">
            <Button onClick={onSavePrompts}>{t('Guardar')}</Button>
            <Button variant="outline" onClick={onResetPrompts}>
              {t('Restablecer original')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
