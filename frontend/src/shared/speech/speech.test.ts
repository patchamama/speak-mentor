import { describe, it, expect } from 'vitest'
import { chunkForSpeech, stripMarkdown } from './speech'

describe('speech helpers', () => {
  it('removes markdown marks', () => {
    expect(stripMarkdown('## Titel\n\n- **Hallo** [Welt](http://x.de) `a`')).toBe('Titel\n\nHallo Welt a')
  })

  it('splits long text into chunks no longer than the limit', () => {
    const chunks = chunkForSpeech('Uno dos. Tres cuatro. Cinco seis.', 20)
    expect(chunks).toEqual(['Uno dos.', 'Tres cuatro.', 'Cinco seis.'])
  })
})
