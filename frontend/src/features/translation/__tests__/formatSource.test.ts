import { describe, it, expect, vi } from 'vitest'
import { addSubtitles, formatSource } from '../formatSource'
import type { LLMProvider } from '@/shared/llm/types'

const provider = (answer: string) =>
  ({ id: 'compatible', chat: vi.fn().mockResolvedValue(answer), listModels: vi.fn() }) as unknown as LLMProvider

describe('formatSource', () => {
  it('joins cut sentences, marks titles as headings and normalizes bullets', () => {
    const text = 'Die Reise\n\nWir fahren morgen\n\nnach Berlin.\n\nGepäck\n\n• ein Koffer\n• eine Tasche'
    expect(formatSource(text)).toBe(
      '## Die Reise\n\nWir fahren morgen nach Berlin.\n\n## Gepäck\n\n- ein Koffer\n- eine Tasche',
    )
  })

  it('leaves a single short line alone', () => {
    expect(formatSource('Hallo Welt')).toBe('Hallo Welt')
  })
})

describe('addSubtitles', () => {
  const markdown = 'Erster Absatz.\n\nZweiter Absatz.\n\nDritter Absatz.'

  it('inserts the subtitles of the model without rewriting the text', async () => {
    const llm = provider('{"subtitles":[{"before":0,"title":"Anfang"},{"before":2,"title":"# Ende\\nx"},{"before":9,"title":"No"}]}')
    expect(await addSubtitles(markdown, 'de', llm)).toBe(
      '## Anfang\n\nErster Absatz.\n\nZweiter Absatz.\n\n## Ende x\n\nDritter Absatz.',
    )
  })

  it('keeps the text when the model fails or answers nonsense', async () => {
    expect(await addSubtitles(markdown, 'de', provider('nope'))).toBe(markdown)
  })

  it('does not ask for a short text or one that already has headings', async () => {
    const llm = provider('{}')
    await addSubtitles('## A\n\nx\n\ny', 'de', llm)
    await addSubtitles('Nur ein Absatz.', 'de', llm)
    expect(llm.chat).not.toHaveBeenCalled()
  })
})
