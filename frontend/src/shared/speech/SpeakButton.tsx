import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { t } from '@/i18n'
import type { Lang } from '@/shared/types'
import { canSpeak, speak, stopSpeaking, stripMarkdown } from './speech'
import { synthesize, useSpeechConnection } from './modelSpeech'

// One voice at a time across every button.
let stopCurrentAudio: () => void = () => {}

export function SpeakButton({ text, lang }: { text: string; lang: Lang }) {
  const [speaking, setSpeaking] = useState(false)
  const model = useSpeechConnection()
  const audio = useRef<HTMLAudioElement | null>(null)
  // Identifies the latest click, so a slow synthesis cannot play after "stop".
  const run = useRef(0)
  useEffect(() => () => {
    run.current++
    audio.current?.pause()
  }, [])
  if (!canSpeak() && !model) return null

  const done = () => setSpeaking(false)

  const speakWithBrowser = () => {
    if (canSpeak()) speak(text, lang, done)
    else done()
  }

  const toggle = async () => {
    stopCurrentAudio()
    const current = ++run.current
    stopCurrentAudio = () => {
      run.current++
      audio.current?.pause()
      done()
    }
    stopSpeaking()
    if (speaking) return done()
    setSpeaking(true)
    if (!model) return speakWithBrowser()
    try {
      const url = await synthesize(model.connection, model.apiKey, stripMarkdown(text))
      if (current !== run.current) return URL.revokeObjectURL(url)
      audio.current = new Audio(url)
      audio.current.onended = () => {
        URL.revokeObjectURL(url)
        done()
      }
      await audio.current.play()
    } catch {
      if (current !== run.current) return
      toast.warning(t('El modelo de voz no respondió; se usa la voz del navegador.'))
      speakWithBrowser()
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={!text.trim()}
      className="text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
    >
      {speaking ? `⏹ ${t('Parar')}` : `🔊 ${t('Escuchar')}`}
    </button>
  )
}
