import { describe, expect, it } from 'vitest'
import appQuelltext from './App.tsx?raw'

// Dieser Test hält am Quelltext fest (app-notiz-laden.test.tsx baut App.tsx auf, prüft aber nur das Laden),
// dass die Sperre für erzeugte Seiten an jeder Stelle sitzt, die den Text einer Notiz
// übernimmt oder speichert. So fällt es auf, wenn eine davon beim Zusammenführen mit dem
// Original verloren geht.
const text = appQuelltext.replace(/\r\n/g, '\n')

function stueck(von: string, bis: string): string {
  const anfang = text.indexOf(von)
  expect(anfang, `Anfang nicht gefunden: ${von}`).toBeGreaterThan(-1)
  const ende = text.indexOf(bis, anfang + von.length)
  expect(ende, `Ende nicht gefunden: ${bis}`).toBeGreaterThan(anfang)
  return text.slice(anfang, ende)
}

const SCHREIBEN = "window.ipc.invoke('workspace:writeFile'"

describe('Sperre für erzeugte Seiten in App.tsx', () => {
  it('übernimmt keine Änderung des Editors, bevor die Sperre gefragt ist', () => {
    const kopf = stueck('const handleEditorChange = useCallback(', 'setEditorCacheForPath(path, markdown)')
    expect(kopf).toContain('if (seiteNurAnzeige(path) || nichtGeladenRef.current === path) return')
  })

  it('speichert beim automatischen Speichern nicht, bevor die Sperre gefragt ist', () => {
    const kopf = stueck('// Auto-save when content changes', SCHREIBEN)
    expect(kopf).toContain('if (seiteNurAnzeige(pathAtStart)) return')
  })

  it('speichert beim Wechsel des Reiters nicht, bevor die Sperre gefragt ist', () => {
    const kopf = stueck('const saveTabMarkdown = useCallback(', SCHREIBEN)
    expect(kopf).toContain('if (seiteNurAnzeige(path)) continue')
  })

  it('macht den Editor einer gesperrten Seite unveränderbar und zeigt den Hinweis', () => {
    expect(text).toContain('const erzeuger = isViewingHistory ? null : gesperrterErzeuger(noteFrontmatter)')
    expect(text).toContain('const nurAnzeige = seiteNurAnzeige(notePath)')
    expect(text).toContain('editable={!isViewingHistory && !nurAnzeige && !nichtGeladen}')
    expect(text).toContain('<ErzeugteSeiteHinweis')
  })
})

describe('Mitschriften in App.tsx', () => {
  it('schreibt die Kopfdaten einer gesperrten Seite weder in den Zwischenspeicher noch auf die Platte', () => {
    const kopf = stueck('onFrontmatterChange={(newRaw) => {', 'frontmatterByPathRef.current.set(notePath, newRaw)')
    expect(kopf).toContain('if (seiteNurAnzeige(notePath) || nichtGeladenRef.current === notePath) return')
  })

  it('stellt keine frühere Fassung einer Mitschrift wieder her', () => {
    const kopf = stueck('onRestore={async (oid) => {', "window.ipc.invoke('knowledge:restore'")
    expect(kopf).toContain('if (seiteImmerGesperrt(versionHistoryPath)) {')
  })

  it('bietet über einer Mitschrift kein „Trotzdem bearbeiten“ an und nimmt dem Editor die Werkzeuge', () => {
    expect(text).toContain('const mitschrift = seiteImmerGesperrt(notePath)')
    expect(text).toContain('{erzeuger !== null && !mitschrift && (')
    expect(text).toContain('<MitschriftSeite')
    expect(text).toContain('nurLesen={mitschrift}')
  })
})
