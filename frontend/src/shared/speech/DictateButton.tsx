import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { t } from '@/i18n'
import type { Lang } from '@/shared/types'
import { useSettingsStore } from '@/stores/settingsStore'
import { BROWSER_WHISPER_MODELS, transcribe } from './transcribe'

const linkClass = 'text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50'

export function DictateButton({ lang, onText }: { lang: Lang; onText: (text: string) => void }) {
  const { connections, transcriptionEngine, setTranscriptionEngine } = useSettingsStore()
  const [recording, setRecording] = useState(false)
  const [busy, setBusy] = useState(false)
  const [percent, setPercent] = useState<number | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const canRecord = typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices)

  useEffect(() => () => {
    const active = recorder.current
    if (active?.state === 'recording') {
      active.onstop = null
      active.stop()
      active.stream.getTracks().forEach((track) => track.stop())
    }
  }, [])

  const run = async (audio: Blob) => {
    setBusy(true)
    setPercent(null)
    try {
      const text = await transcribe(audio, lang, setPercent)
      if (text) onText(text)
      else toast.warning(t('No se reconoció ninguna voz.'))
    } catch (err) {
      toast.error(t('No se pudo transcribir: {message}', { message: err instanceof Error ? err.message : String(err) }))
    } finally {
      setBusy(false)
    }
  }

  const toggleRecording = async () => {
    if (recording) {
      recorder.current?.stop()
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const chunks: Blob[] = []
      const next = new MediaRecorder(stream)
      next.ondataavailable = (event) => chunks.push(event.data)
      next.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        setRecording(false)
        void run(new Blob(chunks, { type: next.mimeType }))
      }
      recorder.current = next
      next.start()
      setRecording(true)
    } catch {
      toast.error(t('No hay acceso al micrófono.'))
    }
  }

  return (
    <div className="flex items-center gap-3 flex-wrap">
      {canRecord && (
        <button type="button" className={linkClass} onClick={toggleRecording} disabled={busy}>
          {recording ? `⏹ ${t('Terminar dictado')}` : `🎤 ${t('Dictar')}`}
        </button>
      )}
      <label className={`${linkClass} cursor-pointer`}>
        📁 {t('Audio')}
        <input
          type="file"
          accept="audio/*,video/*"
          className="sr-only"
          disabled={busy || recording}
          aria-label={t('Transcribir un archivo de audio')}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void run(file)
          }}
        />
      </label>
      <select
        aria-label={t('Motor de transcripción')}
        value={transcriptionEngine}
        onChange={(e) => setTranscriptionEngine(e.target.value)}
        disabled={busy}
        className="max-w-[16rem] text-xs rounded-md border border-input bg-background px-1.5 py-1"
      >
        {BROWSER_WHISPER_MODELS.map((m) => (
          <option key={m.id} value={`browser:${m.id}`}>{m.label}</option>
        ))}
        {connections.filter((c) => c.sttModel).map((c) => (
          <option key={c.id} value={`connection:${c.id}`}>{`${c.name} · ${c.sttModel}`}</option>
        ))}
      </select>
      {busy && (
        <span role="status" className="text-xs text-muted-foreground">
          {t('Transcribiendo...')}{percent !== null && percent < 100 ? ` ${t('descargando modelo {percent}%', { percent })}` : ''}
        </span>
      )}
    </div>
  )
}
