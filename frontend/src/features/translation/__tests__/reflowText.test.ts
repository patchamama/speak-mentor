import { describe, it, expect } from 'vitest'
import { reflowText } from '../reflowText'

describe('reflowText', () => {
  it('joins lines cut in the middle of a sentence', () => {
    expect(reflowText('Der Hund läuft\nschnell durch den\nGarten.')).toBe('Der Hund läuft schnell durch den Garten.')
  })

  it('joins across blank lines while the sentence continues', () => {
    expect(reflowText('Der Hund läuft sehr schnell und ohne Pause durch den großen\n\n\nschönen Garten.')).toBe(
      'Der Hund läuft sehr schnell und ohne Pause durch den großen schönen Garten.',
    )
  })

  it('keeps a paragraph break after a finished sentence followed by a blank line', () => {
    expect(reflowText('Erster Satz.\n\n\nZweiter Satz.')).toBe('Erster Satz.\n\nZweiter Satz.')
  })

  it('keeps short titles, lists and code blocks', () => {
    expect(reflowText('Einleitung\n\nDer Text beginnt\nhier.')).toBe('Einleitung\n\nDer Text beginnt hier.')
    expect(reflowText('Wir brauchen:\n- Brot und\nButter\n- Milch\n\nDanke.')).toBe(
      'Wir brauchen:\n- Brot und Butter\n- Milch\n\nDanke.',
    )
    expect(reflowText('```\na\nb\n```')).toBe('```\na\nb\n```')
  })

  it('rebuilds hyphenated words but keeps suspended hyphens', () => {
    expect(reflowText('eine Wörter-\ntrennung')).toBe('eine Wörtertrennung')
    expect(reflowText('der Ein-\nund Ausgang')).toBe('der Ein- und Ausgang')
  })
})
