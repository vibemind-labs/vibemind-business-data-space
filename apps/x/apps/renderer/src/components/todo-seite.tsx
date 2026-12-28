import { useState } from 'react'
import { FreigabeView } from '@/components/freigabe-view'
import { FreigabenAbschnitt } from '@/components/freigaben-abschnitt'
import { KeepAliveSection } from '@/components/keep-alive-section'
import { TodoView, type TodoViewProps } from '@/components/todo-view'
import { FREIGABEN_ENABLED } from '@/lib/feature-flags'

type TodoSeiteProps = Omit<TodoViewProps, 'vorAufgaben'>

function MitFreigaben(props: TodoSeiteProps) {
  const [kennung, setKennung] = useState<string | null>(null)
  return (
    <>
      {/* Nur ausgeblendet, damit halb getippter Text bleibt. React hält dabei die Effekte an: keine Tastenkürzel, kein
          Holen; beim Zurückkommen holt der Abschnitt frisch. */}
      <KeepAliveSection visible={kennung === null}>
        <TodoView {...props} vorAufgaben={<FreigabenAbschnitt onOeffnen={setKennung} />} />
      </KeepAliveSection>
      {kennung !== null && <FreigabeView kennung={kennung} onZurueck={() => setKennung(null)} />}
    </>
  )
}

/** VibeMind: die Todo-Seite, mit dem Schalter der VibeMind-App dazu die Freigaben aus Sales und ihr Blatt. */
export function TodoSeite(props: TodoSeiteProps) {
  return FREIGABEN_ENABLED ? <MitFreigaben {...props} /> : <TodoView {...props} />
}
