import { useState } from 'react'
import { t } from '@/i18n'
import type { Lang } from '@/shared/types'
import { canSpeak, speak, stopSpeaking } from './speech'

export function SpeakButton({ text, lang }: { text: string; lang: Lang }) {
  const [speaking, setSpeaking] = useState(false)
  if (!canSpeak()) return null

  const toggle = () => {
    if (speaking) {
      stopSpeaking()
      setSpeaking(false)
      return
    }
    speak(text, lang, () => setSpeaking(false))
    setSpeaking(true)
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
