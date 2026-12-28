import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErzeugteSeiteHinweis } from './erzeugte-seite-hinweis'

afterEach(cleanup)

describe('ErzeugteSeiteHinweis', () => {
  it('sagt bei einer gesperrten Seite, dass sie nur angezeigt wird, und nennt den Erzeuger', () => {
    render(<ErzeugteSeiteHinweis erzeuger="selbstbild" freigegeben={false} onFreigeben={() => {}} />)
    const zeile = screen.getByRole('status')
    expect(zeile.textContent).toContain('automatisch erzeugt')
    expect(zeile.textContent).toContain('selbstbild')
    expect(zeile.textContent).toContain('nur angezeigt')
  })

  it('gibt die Seite erst auf den Knopf hin frei', () => {
    const onFreigeben = vi.fn()
    render(<ErzeugteSeiteHinweis erzeuger="selbstbild" freigegeben={false} onFreigeben={onFreigeben} />)
    expect(onFreigeben).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Trotzdem bearbeiten' }))
    expect(onFreigeben).toHaveBeenCalledTimes(1)
  })

  it('zeigt nach der Freigabe keinen Knopf mehr und warnt vor der Folge', () => {
    render(<ErzeugteSeiteHinweis erzeuger="selbstbild" freigegeben onFreigeben={() => {}} />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByRole('status').textContent).toContain('nicht mehr automatisch aktualisiert')
  })
})
