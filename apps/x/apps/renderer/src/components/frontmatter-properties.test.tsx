import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FrontmatterProperties } from './frontmatter-properties'

afterEach(cleanup)

// So schreibt die Leiste selbst nicht: Leerzeile, Einrückung, leerer Wert, Reihenfolge.
const KOPF = '---\nlive:\n  aktiv: ja\n\nstatus:   offen\nleer:\nthemen:\n    - eins\n---'

function zeige(raw: string | null) {
  const onRawChange = vi.fn<(raw: string | null) => void>()
  render(<FrontmatterProperties raw={raw} onRawChange={onRawChange} />)
  fireEvent.click(screen.getByRole('button', { name: /^Properties/ }))
  return onRawChange
}
const verlasse = (feld: HTMLElement, wert?: string) => {
  fireEvent.focus(feld)
  if (wert !== undefined) fireEvent.change(feld, { target: { value: wert } })
  fireEvent.blur(feld)
}

describe('FrontmatterProperties', () => {
  it('meldet nichts, wenn ein Feld nur angeklickt und wieder verlassen wird', () => {
    const onRawChange = zeige(KOPF)
    verlasse(screen.getByDisplayValue('offen'))
    screen.getAllByPlaceholderText('Add...').forEach((feld) => verlasse(feld))
    expect(onRawChange).not.toHaveBeenCalled()
  })

  it('meldet eine Änderung, auch die zurück zum ersten Wert', () => {
    const onRawChange = zeige(KOPF)
    verlasse(screen.getByDisplayValue('offen'), 'fertig')
    expect(onRawChange.mock.lastCall?.[0]).toContain('status: fertig')
    onRawChange.mockClear()
    verlasse(screen.getByDisplayValue('fertig'), 'offen')
    expect(onRawChange).toHaveBeenCalled()
    expect(onRawChange.mock.lastCall?.[0]).toContain('status: offen')
  })

  it('ein neues Feld ohne Wert bleibt stehen und wird mit seinem Wert gemeldet', () => {
    const onRawChange = zeige('---\nstatus: offen\n---')
    fireEvent.click(screen.getByRole('button', { name: 'Add property' }))
    const name = screen.getByPlaceholderText('Property name')
    fireEvent.change(name, { target: { value: 'ort' } })
    fireEvent.keyDown(name, { key: 'Enter' })
    verlasse(screen.getAllByRole<HTMLInputElement>('textbox').at(-1)!, 'Halle')
    expect(onRawChange.mock.lastCall?.[0]).toBe('---\nstatus: offen\nort: Halle\n---')
  })
})
