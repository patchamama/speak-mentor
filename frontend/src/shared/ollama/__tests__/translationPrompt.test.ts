import { describe, it, expect } from 'vitest'
import { buildPrompt } from '../promptBuilder'

const base = { mode: 'translation', text: 'Hallo', sourceLang: 'de', targetLang: 'es', level: 'B1' } as const

describe('translation prompt', () => {
  it('asks for Markdown even with a saved system prompt', () => {
    const { system } = buildPrompt({ ...base, systemOverride: 'OLD PROMPT' })
    expect(system).toContain('OLD PROMPT')
    expect(system).toContain('Markdown')
    expect(system).not.toContain('SIMPLIFY')
  })

  it('adds simplification and user instructions only when requested', () => {
    const { system } = buildPrompt({ ...base, simplify: true, extraInstructions: 'Usa vosotros' })
    expect(system).toContain('SIMPLIFY')
    expect(system).toContain('Usa vosotros')
  })
})
