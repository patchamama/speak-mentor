import { describe, it, expect, vi, beforeEach } from 'vitest'
import { runAi } from '@/shared/ai/client'
import { splitSentences, translateWithOpus } from '../opus'

vi.mock('@/shared/ai/client', () => ({ runAi: vi.fn() }))

describe('splitSentences', () => {
  it('splits sentences but not numbers, ordinals or abbreviations', () => {
    expect(splitSentences('Er kommt am 3. Mai. Es kostet 3.5 Euro, z. B. Brot! Gut?')).toEqual([
      'Er kommt am 3. Mai.', 'Es kostet 3.5 Euro, z. B. Brot!', 'Gut?',
    ])
  })
})

describe('translateWithOpus', () => {
  beforeEach(() => {
    vi.mocked(runAi).mockReset()
    vi.mocked(runAi).mockImplementation(async (request) =>
      request.task === 'translate' ? `<${request.text}>` : '')
  })

  it('translates sentence by sentence and keeps paragraphs, lists and code', async () => {
    const response = await translateWithOpus('## Titel\n\nEins. Zwei.\n\n- Brot\n\n```\nnpm i\n```', 'de', 'es', 'B1')
    expect(response.translation).toBe('## <Titel>\n\n<Eins.> <Zwei.>\n\n- <Brot>\n\n```\nnpm i\n```')
    expect(response).toMatchObject({ source_lang: 'de', target_lang: 'es', level: 'B1' })
    expect(vi.mocked(runAi).mock.calls[0][0]).toMatchObject({ task: 'translate', model: 'Xenova/opus-mt-de-es' })
  })
})
