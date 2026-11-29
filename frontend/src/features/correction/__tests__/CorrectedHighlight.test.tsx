import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CorrectionContainer } from '../CorrectionContainer'
import { ErrorHighlight } from '../components/ErrorHighlight'
import type { CorrectionResponse } from '@/shared/ollama/schemas'

const chat = vi.fn()
const provider = { chat }
vi.mock('@/shared/llm/hooks', () => ({
  useActiveLLMProvider: () => ({ provider, locked: null, config: { model: 'm' } }),
}))

type CorrectionError = CorrectionResponse['errors'][number]

const err = (original: string, correction: string): CorrectionError => ({
  original,
  correction,
  type: 'case',
  severity: 'major',
  explanation: 'x',
})

/** Renders the corrected text and returns [highlighted text, error index] pairs in reading order. */
function highlights(sourceText: string, corrected: string, errors: CorrectionError[]) {
  const onClick = vi.fn()
  const { container } = render(
    <ErrorHighlight
      text={corrected}
      sourceText={sourceText}
      errors={errors}
      field="correction"
      activeErrorIdx={null}
      onErrorClick={onClick}
    />,
  )
  expect(container.textContent).toBe(corrected)
  return Array.from(container.querySelectorAll('span.cursor-pointer')).map((span) => {
    fireEvent.click(span)
    return [span.textContent, onClick.mock.lastCall?.[0]]
  })
}

describe('highlights in the corrected text', () => {
  it('highlights both parts of a correction written with an ellipsis', () => {
    expect(
      highlights('Ich anrufe dich morgen.', 'Ich rufe dich morgen an.', [
        err('Ich anrufe', 'Ich rufe … an'),
      ]),
    ).toEqual([['Ich rufe', 0], ['an', 0]])
  })

  it('highlights the changed word when the model describes the change instead of quoting it', () => {
    expect(
      highlights('Ich helfe den Mann.', 'Ich helfe dem Mann.', [err('den', 'den → dem')]),
    ).toEqual([['dem', 0]])
  })

  it('links each of two neighbouring changes to its own error', () => {
    expect(
      highlights('Mit meine alte Freund.', 'Mit meinem alten Freund.', [
        err('meine', 'Dativ: meinem'),
        err('alte', 'Dativ: alten'),
      ]),
    ).toEqual([['meinem', 0], ['alten', 0 + 1]])
  })

  it('picks the occurrence that was changed, not an earlier identical word', () => {
    const { container } = render(
      <ErrorHighlight
        text="Der Hund sieht der Frau nach."
        sourceText="Der Hund sieht die Frau nach."
        errors={[err('die', 'der')]}
        field="correction"
        activeErrorIdx={null}
        onErrorClick={() => {}}
      />,
    )
    const span = container.querySelector('span.cursor-pointer')!
    expect(span.textContent).toBe('der')
    expect(span.previousElementSibling?.textContent).toBe('Der Hund sieht ')
  })

  it('follows the change when the wrong word also appears earlier and was right there', () => {
    expect(
      highlights('Die Frau sieht die Kind.', 'Die Frau sieht das Kind.', [err('die', 'das')]),
    ).toEqual([['das', 0]])
  })

  it('ignores quotes and capitalisation added by the model', () => {
    expect(
      highlights('heute ich gehe.', 'Heute gehe ich.', [err('heute ich gehe', '"heute gehe ich"')]),
    ).toEqual([['Heute gehe ich', 0]])
  })

  it('keeps highlighting exact matches', () => {
    render(
      <ErrorHighlight
        text="Ich helfe dem Mann."
        sourceText="Ich helfe den Mann."
        errors={[err('den Mann', 'dem Mann')]}
        field="correction"
        activeErrorIdx={0}
        onErrorClick={() => {}}
      />,
    )
    expect(screen.getByText('dem Mann')).toHaveAttribute('title', 'case: den Mann')
  })
})

describe('highlights after correcting', () => {
  it('stay in both texts while the learner types the next one', async () => {
    chat.mockResolvedValue(
      JSON.stringify({
        corrected: 'Ich helfe dem Mann.',
        level_assessment: { detected_level: 'A2', target_level: 'B1', gap_notes: '' },
        errors: [err('den', 'den → dem')],
        summary: { error_count: 1, by_type: { case: 1 }, main_focus: 'Dativ' },
        tips: [],
      }),
    )
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <CorrectionContainer />
      </QueryClientProvider>,
    )
    const box = container.querySelector('textarea')!
    fireEvent.change(box, { target: { value: 'Ich helfe den Mann.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Corregir' }))
    await screen.findByText('dem', { selector: 'span.cursor-pointer' })

    fireEvent.change(box, { target: { value: '' } })

    const marked = Array.from(container.querySelectorAll('span.cursor-pointer'), (s) => s.textContent)
    expect(marked).toEqual(['dem', 'den'])
  })
})
