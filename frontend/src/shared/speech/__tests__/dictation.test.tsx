import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { DictateButton } from '../DictateButton'
import { transcribe } from '../transcribe'
import { useSettingsStore } from '@/stores/settingsStore'

const connection = { id: 'c1', name: 'Whisper server', baseUrl: 'http://localhost:8000/v1/', models: ['m'], model: 'm', sttModel: 'whisper-1' }
const audio = new File(['x'], 'a.wav', { type: 'audio/wav' })

describe('dictation', () => {
  beforeEach(() => useSettingsStore.setState({ connections: [connection], transcriptionEngine: 'connection:c1' }))
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends audio to the transcription endpoint of the connection', async () => {
    const requests: Request[] = []
    vi.stubGlobal('fetch', vi.fn(async (request: Request) => {
      requests.push(request)
      return new Response(JSON.stringify({ text: ' Hallo ' }), { headers: { 'content-type': 'application/json' } })
    }))
    await expect(transcribe(audio, 'de')).resolves.toBe('Hallo')
    expect(requests[0].url).toBe('http://localhost:8000/v1/audio/transcriptions')
    expect(requests[0].headers.get('authorization')).toBeNull()
  })

  it('delivers the text of an uploaded audio file and offers every engine', async () => {
    vi.stubGlobal('fetch', vi.fn(async () =>
      new Response(JSON.stringify({ text: 'Guten Tag' }), { headers: { 'content-type': 'application/json' } })))
    const onText = vi.fn()
    render(<DictateButton lang="de" onText={onText} />)
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toContain('Whisper server · whisper-1')
    expect(screen.getAllByRole('option')).toHaveLength(4)
    fireEvent.change(screen.getByLabelText('Transcribir un archivo de audio'), { target: { files: [audio] } })
    await waitFor(() => expect(onText).toHaveBeenCalledWith('Guten Tag'))
  })
})
