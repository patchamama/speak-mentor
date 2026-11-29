import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, renderHook, act } from '@testing-library/react'
import { ErrorPanel } from '../components/ErrorPanel'
import { ErrorHighlight } from '../components/ErrorHighlight'
import { OptimalText } from '../components/OptimalText'
import { useCorrectionPipeline } from '../hooks/useCorrectionPipeline'
import { buildPrompt } from '@/shared/ollama/promptBuilder'

const chat = vi.fn()
const provider = { chat }
vi.mock('@/shared/llm/hooks', () => ({
  useActiveLLMProvider: () => ({ provider, locked: null, config: { model: 'm' } }),
}))

const base = { severity: 'major' as const, explanation: 'x', type: 'case' as const }
const errors = [
  { ...base, original: 'ein Mann', correction: 'einen Mann' },
  { ...base, original: 'die Hund', correction: 'den Hund' },
]
const scrollTo = vi.fn()
const scrollIntoView = vi.fn()

beforeEach(() => {
  localStorage.clear()
  chat.mockReset()
  scrollTo.mockReset()
  Object.assign(Element.prototype, { scrollTo, scrollIntoView })
})
afterEach(cleanup)

describe('scrollable error list', () => {
  const panel = (layout: 'cards' | 'detailed', activeIdx: number | null, focusRequest = 0) => (
    <ErrorPanel errors={errors} activeIdx={activeIdx} onSelect={vi.fn()} layout={layout} focusRequest={focusRequest} />
  )

  it.each(['cards', 'detailed'] as const)('scrolls inside its own box (%s)', (layout) => {
    render(panel(layout, null))
    const box = screen.getByTestId('error-scroll')
    expect(box.className).toContain('overflow-y-auto')
    expect(box.className).toContain('max-h-')
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it.each(['cards', 'detailed'] as const)('brings the referenced error to the top, again on a repeated click (%s)', (layout) => {
    const { rerender } = render(panel(layout, null))
    rerender(panel(layout, 1, 1))
    expect(scrollTo).toHaveBeenCalledTimes(1)
    expect(scrollTo.mock.instances[0]).toBe(screen.getByTestId('error-scroll'))
    expect(scrollTo.mock.calls[0][0]).toHaveProperty('top')
    rerender(panel(layout, 1, 2))
    expect(scrollTo).toHaveBeenCalledTimes(2)
  })

  it('marks the referenced card', () => {
    render(panel('cards', 1, 1))
    expect(screen.getByText('den Hund').closest('[data-active="true"]')).not.toBeNull()
  })
})

describe('clickable corrected text', () => {
  it('highlights the corrections and reports which error was clicked', () => {
    const onClick = vi.fn()
    render(<ErrorHighlight text="Ich sehe einen Mann und den Hund." errors={errors} field="correction" activeErrorIdx={null} onErrorClick={onClick} />)
    fireEvent.click(screen.getByText('den Hund'))
    expect(onClick).toHaveBeenCalledWith(1)
  })
})

describe('optimal text', () => {
  const correction = {
    corrected: 'Ich sehe einen Mann.',
    level_assessment: { detected_level: 'A2', target_level: 'B2', gap_notes: '' },
    errors: [], summary: { error_count: 0, by_type: {}, main_focus: '' }, tips: [],
  }
  const reply = (system: string, optimal: unknown) => {
    if (/optimal version/i.test(system)) return optimal
    if (/"ok"/.test(system)) return { ok: true, fixed: null }
    return correction
  }

  it('asks for the selected level, keeping the meaning', () => {
    const prompt = buildPrompt({ mode: 'optimal', originalText: 'Ich sehe ein Mann', correctedText: 'Ich sehe einen Mann', level: 'C1', explanationLang: 'de' })
    expect(prompt.system).toContain('C1')
    expect(prompt.system).toContain('German')
    expect(prompt.system).toMatch(/meaning/i)
    expect(prompt.user).toContain('Ich sehe einen Mann')
  })

  it('is generated with every correction, even without the extra passes', async () => {
    chat.mockImplementation(async (p: { system: string }) =>
      JSON.stringify(reply(p.system, { text: 'Mir fällt ein Mann auf.', notes: ['auffallen'] })))
    const { result } = renderHook(() => useCorrectionPipeline())
    await act(() => result.current.run('Ich sehe ein Mann.', 'B2', 'es', ['correction']))
    expect(result.current.state.optimal.data).toEqual({ level: 'B2', text: 'Mir fällt ein Mann auf.', notes: ['auffallen'] })
  })

  it('does not affect the correction when it fails', async () => {
    chat.mockImplementation(async (p: { system: string }) => JSON.stringify(reply(p.system, { nope: true })))
    const { result } = renderHook(() => useCorrectionPipeline())
    await act(() => result.current.run('x', 'A1', 'es', ['correction']))
    expect(result.current.state.correction.status).toBe('done')
    expect(result.current.state.optimal.status).toBe('error')
  })

  const done = { status: 'done' as const, error: null, elapsedMs: 1, data: { level: 'B1' as const, text: 'Optimal.', notes: ['porque'] } }

  it('shows the text with its level and offers another level', () => {
    const onGenerate = vi.fn()
    render(<OptimalText state={done} selectedLevel="C1" busy={false} onGenerate={onGenerate} />)
    expect(screen.getByText('Optimal.')).toBeDefined()
    expect(screen.getByText(/Texto óptimo \(B1\)/)).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: /Generar para C1/ }))
    expect(onGenerate).toHaveBeenCalled()
  })

  it('offers a retry after a failure', () => {
    const onGenerate = vi.fn()
    render(<OptimalText state={{ status: 'error', data: null, error: 'boom', elapsedMs: 1 }} selectedLevel="A2" busy={false} onGenerate={onGenerate} />)
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(onGenerate).toHaveBeenCalled()
  })
})
