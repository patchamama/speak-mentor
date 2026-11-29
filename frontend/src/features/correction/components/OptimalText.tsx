import { t } from '@/i18n'
import { Button } from '@/shared/ui/Button'
import { Spinner } from '@/shared/ui/Spinner'
import type { CEFRLevel } from '@/shared/types'
import type { OptimalResult, PassState } from '../hooks/useCorrectionPipeline'

export function OptimalContent({ result }: { result: OptimalResult }) {
  return (
    <>
      <p className="text-sm leading-relaxed whitespace-pre-wrap" lang="de">{result.text}</p>
      {result.notes.length > 0 && (
        <ul className="list-disc pl-5 text-xs text-muted-foreground space-y-1">
          {result.notes.map((note, i) => <li key={i}>{note}</li>)}
        </ul>
      )}
    </>
  )
}

interface OptimalTextProps {
  state: PassState<OptimalResult>
  selectedLevel: CEFRLevel
  busy: boolean
  onGenerate: () => void
}

export function OptimalText({ state, selectedLevel, busy, onGenerate }: OptimalTextProps) {
  if (state.status === 'idle') return null
  const level = state.data?.level ?? selectedLevel

  return (
    <section className="rounded-lg border border-green-500/30 bg-green-500/5 p-4 space-y-2" aria-live="polite">
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
        ✨ {t('Texto óptimo ({level})', { level })}
      </p>
      {state.status === 'running' && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner className="h-4 w-4" /> {t('Generando el texto óptimo...')}
        </p>
      )}
      {state.status === 'error' && (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-destructive">{t('No se pudo generar el texto óptimo.')}</p>
          <p className="text-xs text-muted-foreground break-words">{state.error}</p>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onGenerate}>{t('Reintentar')}</Button>
        </div>
      )}
      {state.status === 'done' && state.data && (
        <>
          <OptimalContent result={state.data} />
          {state.data.level !== selectedLevel && (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onGenerate}>
              {t('Generar para {level}', { level: selectedLevel })}
            </Button>
          )}
        </>
      )}
    </section>
  )
}
