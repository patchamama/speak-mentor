import { useEffect, useMemo, useState } from 'react'
import { msg, t } from '@/i18n'
import { cn } from '@/lib/utils'
import { useActiveLLMProvider } from '@/shared/llm/hooks'
import { useGitHubActivityStore } from '@/stores/githubActivityStore'
import { useOllamaActivityStore } from '@/stores/ollamaActivityStore'
import { useUnlockStore } from '@/stores/unlockStore'

type Status = 'off' | 'checking' | 'ok' | 'error'

const COLORS: Record<Status, string> = {
  off: 'bg-muted-foreground/40',
  checking: 'bg-yellow-400 animate-pulse',
  ok: 'bg-green-500',
  error: 'bg-red-500',
}

const GITHUB_LABELS: Record<Status, string> = {
  off: msg('GitHub: sin token disponible'),
  checking: msg('GitHub: comprobando el token…'),
  ok: msg('GitHub: token correcto'),
  error: msg('GitHub: token rechazado o sin conexión'),
}

const LLM_LABELS: Record<Status, string> = {
  off: msg('LLM: sin configurar o bloqueado'),
  checking: msg('LLM: conectando…'),
  ok: msg('LLM: conectado'),
  error: msg('LLM: sin conexión'),
}

/** Status of an asynchronous check; `check` is null when there is nothing to check. */
function useCheck(check: (() => Promise<unknown>) | null): Status {
  const [state, setState] = useState<{ check: unknown; status: Status }>({ check: null, status: 'off' })
  useEffect(() => {
    if (!check) return
    let current = true
    check().then(
      () => current && setState({ check, status: 'ok' }),
      () => current && setState({ check, status: 'error' }),
    )
    return () => {
      current = false
    }
  }, [check])
  if (!check) return 'off'
  return state.check === check ? state.status : 'checking'
}

function Led({ name, status, label, busy }: { name: string; status: Status; label: string; busy: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" title={label} aria-label={label} role="status">
      <span className={cn('h-2 w-2 rounded-full inline-block', busy ? 'bg-green-400 animate-pulse' : COLORS[status])} />
      <span>{name}</span>
    </span>
  )
}

export function StatusLeds() {
  const token = useUnlockStore((s) => s.githubToken)
  const { provider } = useActiveLLMProvider()
  const writing = useGitHubActivityStore((s) => s.writing > 0)
  const thinking = useOllamaActivityStore((s) => s.busy)

  const checkToken = useMemo(() => {
    if (!token) return null
    return async () => {
      const response = await fetch('https://api.github.com/user', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      if (!response.ok) throw new Error('rejected')
    }
  }, [token])
  const checkModel = useMemo(() => (provider ? () => provider.listModels() : null), [provider])

  const github = useCheck(checkToken)
  const llm = useCheck(checkModel)

  return (
    <>
      <Led name="GH" status={github} busy={writing} label={t(writing ? msg('GitHub: guardando…') : GITHUB_LABELS[github])} />
      <Led name="LLM" status={llm} busy={thinking} label={t(thinking ? msg('LLM: procesando…') : LLM_LABELS[llm])} />
    </>
  )
}
