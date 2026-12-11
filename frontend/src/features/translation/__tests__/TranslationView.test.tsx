import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { TranslationView } from '../TranslationView'
import { useContentStore } from '@/stores/contentStore'

const mockResult = {
  source_lang: 'es',
  target_lang: 'de',
  level: 'A2' as const,
  translation: 'Als ich ein Kind war, hat meine Oma Empanadas gekocht.',
  alternatives: [
    { text: 'Als ich klein war, ...', register: 'informal' as const, note: 'Más coloquial' },
  ],
  vocabulary_notes: [
    { source_term: 'empanadas', target_term: 'Empanadas', type: 'cultural' as const, explanation: 'Préstamo léxico' },
  ],
  grammar_notes: [
    { topic: 'Perfekt', explanation: 'Pasado coloquial en A2', level_relevant: 'A2' as const },
  ],
  level_adaptation_notes: 'Estructura simple para A2.',
}

describe('TranslationView', () => {
  it('renders textarea and translate button', () => {
    render(
      <TranslationView
        result={null} rawError={null} loading={false} saving={false} savedSessionId={null}
        onTranslate={vi.fn()} onSave={vi.fn()}
      />
    )
    expect(screen.getByRole('textbox')).toBeDefined()
    expect(screen.getByText('Traducir')).toBeDefined()
  })

  it('calls onTranslate when button clicked with text', () => {
    const onTranslate = vi.fn()
    render(
      <TranslationView
        result={null} rawError={null} loading={false} saving={false} savedSessionId={null}
        onTranslate={onTranslate} onSave={vi.fn()}
      />
    )
    const textarea = screen.getByRole('textbox')
    fireEvent.change(textarea, { target: { value: 'Hallo Welt' } })
    fireEvent.click(screen.getByText('Traducir'))
    expect(onTranslate).toHaveBeenCalledWith('Hallo Welt', 'de', 'es', 'B1')
  })

  it('shows primary translation when result provided', () => {
    render(
      <TranslationView
        result={mockResult} rawError={null} loading={false} saving={false} savedSessionId={null}
        onTranslate={vi.fn()} onSave={vi.fn()}
      />
    )
    expect(screen.getByText('Als ich ein Kind war, hat meine Oma Empanadas gekocht.')).toBeDefined()
  })

  it('shows vocabulary and grammar notes', () => {
    render(
      <TranslationView
        result={mockResult} rawError={null} loading={false} saving={false} savedSessionId={null}
        onTranslate={vi.fn()} onSave={vi.fn()}
      />
    )
    expect(screen.getByText('Vocabulario')).toBeDefined()
    expect(screen.getByText('Gramática')).toBeDefined()
  })

  it('shows level adaptation note', () => {
    render(
      <TranslationView
        result={mockResult} rawError={null} loading={false} saving={false} savedSessionId={null}
        onTranslate={vi.fn()} onSave={vi.fn()}
      />
    )
    expect(screen.getByText('Estructura simple para A2.')).toBeDefined()
  })
})

describe('TranslationView options', () => {
  const idle = { rawError: null, loading: false, saving: false, savedSessionId: null, onSave: vi.fn() }

  it('joins broken lines before translating', () => {
    const onTranslate = vi.fn()
    render(<TranslationView {...idle} result={null} onTranslate={onTranslate} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hallo\nWelt' } })
    fireEvent.click(screen.getByText('Traducir'))
    expect(onTranslate).toHaveBeenCalledWith('Hallo Welt', 'de', 'es', 'B1')
  })

  it('renders the translation as Markdown', () => {
    render(<TranslationView {...idle} result={{ ...mockResult, translation: '## Titel\n\nText' }} onTranslate={vi.fn()} />)
    expect(screen.getByRole('heading', { name: 'Titel' })).toBeDefined()
  })

  it('shows the instructions box only when customizing', () => {
    render(<TranslationView {...idle} result={null} onTranslate={vi.fn()} />)
    expect(screen.queryByLabelText('Instrucciones adicionales')).toBeNull()
    fireEvent.click(screen.getByLabelText('Personalizar instrucciones'))
    expect(screen.getByLabelText('Instrucciones adicionales')).toBeDefined()
  })
})

describe('TranslationView input preview', () => {
  it('shows markup from the input as text instead of injecting it', () => {
    const { container } = render(
      <TranslationView result={null} rawError={null} loading={false} saving={false} savedSessionId={null} onTranslate={vi.fn()} onSave={vi.fn()} />
    )
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: '<img src=x onerror=alert(1)>\n\nZweiter' } })
    fireEvent.click(screen.getByText('Renderizar'))
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText(/<img src=x onerror=alert\(1\)>/, { ignore: "textarea" })).toBeDefined()
    expect(screen.getByText('Zweiter', { selector: 'p' })).toBeDefined()
  })
})

describe('TranslationView translator choice', () => {
  it('disables the prompt options when OPUS-MT is chosen', () => {
    render(
      <TranslationView result={null} rawError={null} loading={false} saving={false} savedSessionId={null} onTranslate={vi.fn()} onSave={vi.fn()} />
    )
    fireEvent.change(screen.getByLabelText('Traductor'), { target: { value: 'opus' } })
    expect(screen.getByLabelText<HTMLInputElement>('Simplificar oraciones').disabled).toBe(true)
    expect(screen.getByLabelText<HTMLInputElement>('Personalizar instrucciones').disabled).toBe(true)
    expect(screen.getByLabelText<HTMLInputElement>('Unir líneas cortadas').disabled).toBe(false)
    expect(screen.queryByLabelText('Instrucciones adicionales')).toBeNull()
    fireEvent.change(screen.getByLabelText('Traductor'), { target: { value: 'llm' } })
  })
})

describe('TranslationView output area', () => {
  const idle = { rawError: null, loading: false, saving: false, savedSessionId: null, onSave: vi.fn() }

  it('shows the result of the last action chosen and offers it as a download', () => {
    render(<TranslationView {...idle} result={mockResult} onTranslate={vi.fn()} />)
    expect(screen.getAllByText('Descargar Markdown')).toHaveLength(1)
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: 'Die Reise\n\nWir fahren\n\nnach Berlin.' } })
    fireEvent.click(screen.getByText('Renderizar'))
    expect(screen.getByRole('heading', { name: 'Die Reise' })).toBeDefined()
    expect(screen.getByText('Wir fahren nach Berlin.')).toBeDefined()
    expect(screen.queryByText(mockResult.translation)).toBeNull()
    expect(screen.getAllByText('Descargar Markdown')).toHaveLength(1)
    fireEvent.click(screen.getByText('Traducir'))
    expect(screen.getByText(mockResult.translation)).toBeDefined()
    expect(screen.queryByRole('heading', { name: 'Die Reise' })).toBeNull()
    expect(useContentStore.getState().pages.translation).toBe(true)
  })
})
