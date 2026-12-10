import type { Lang } from '@/shared/types'

const VOICE_LANG: Record<Lang, string> = { de: 'de-DE', es: 'es-ES' }
// Some browsers silently stop long utterances, so text is spoken in short chunks.
const CHUNK_LIMIT = 200

export function stripMarkdown(markdown: string): string {
  return markdown
    .replace(/```[^\n]*\n?/g, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^[ \t]*(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/[*_`~|]/g, '')
    .trim()
}

export function chunkForSpeech(text: string, limit = CHUNK_LIMIT): string[] {
  const sentences = text.match(/[^.!?…\n]+[.!?…]*/g) ?? []
  const chunks: string[] = []
  for (const sentence of sentences.map((s) => s.trim()).filter(Boolean)) {
    const last = chunks[chunks.length - 1]
    if (last && last.length + sentence.length + 1 <= limit) chunks[chunks.length - 1] = `${last} ${sentence}`
    else chunks.push(sentence)
  }
  return chunks
}

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel()
}

export function speak(text: string, lang: Lang, onDone: () => void): void {
  stopSpeaking()
  const chunks = chunkForSpeech(stripMarkdown(text))
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.startsWith(lang))
  chunks.forEach((chunk, i) => {
    const utterance = new SpeechSynthesisUtterance(chunk)
    utterance.lang = VOICE_LANG[lang]
    if (voice) utterance.voice = voice
    if (i === chunks.length - 1) utterance.onend = onDone
    utterance.onerror = onDone
    window.speechSynthesis.speak(utterance)
  })
}
