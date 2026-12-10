import { useState } from 'react'
import { toast } from 'sonner'
import { t } from '@/i18n'
import { BROWSER_LLM_MODELS, generateInBrowser } from '@/shared/llm/providers/browser'
import { Button } from '@/shared/ui/Button'
import { Spinner } from '@/shared/ui/Spinner'
import { useSettingsStore } from '@/stores/settingsStore'

export function BrowserModelsSection() {
  const { browserModel, selectBrowserModel } = useSettingsStore()
  const [testing, setTesting] = useState<string | null>(null)

  const download = async (model: string) => {
    selectBrowserModel(model)
    setTesting(model)
    try {
      await generateInBrowser(model, 'Reply with OK.', 'OK?', 8)
      toast.success(t('Modelo listo'))
    } catch (err) {
      toast.error(t('Falló la conexión: {message}', { message: err instanceof Error ? err.message : String(err) }))
    } finally {
      setTesting(null)
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        {t('Gratis y sin servidor: el modelo se descarga una vez y corre en tu equipo (GPU con WebGPU, si no CPU). La calidad es bastante menor que con Ollama, sobre todo en corrección y ejercicios.')}
      </p>
      {BROWSER_LLM_MODELS.map((m) => (
        <div key={m.id} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
          <span className="flex-1">{m.label}{browserModel === m.id ? ' ✓' : ''}</span>
          <Button size="sm" variant="outline" disabled={testing !== null} onClick={() => download(m.id)}>
            {testing === m.id ? <><Spinner className="mr-2" />{t('Preparando...')}</> : t('Descargar y usar')}
          </Button>
        </div>
      ))}
    </div>
  )
}
