import { useEffect, useState } from 'react'
import { FreigabeView } from '@/components/freigabe-view'
import { FreigabenAbschnitt } from '@/components/freigaben-abschnitt'
import { KeepAliveSection } from '@/components/keep-alive-section'
import { TodoView, type TodoViewProps } from '@/components/todo-view'
import { FREIGABEN_ENABLED } from '@/lib/feature-flags'

type TodoProps = Omit<TodoViewProps, 'vorAufgaben'>
type TodoSeiteProps = TodoProps & {
  /** Wie oft „Todos“ aufgerufen wurde, gleich auf welchem Weg. Jeder Aufruf führt vom Blatt zurück zur Liste. */
  todosRufe?: number
}

function MitFreigaben({ todosRufe = 0, ...props }: TodoSeiteProps) {
  // Das Blatt gilt nur bis zum nächsten Aufruf von „Todos“; darum steht dabei, bei welchem Stand es aufging.
  const [blatt, setBlatt] = useState<{ kennung: string; rufe: number } | null>(null)
  const kennung = blatt?.rufe === todosRufe ? blatt.kennung : null
  // Räumt auch auf, wenn Rowboat den ganzen Bereich ausblendet: wer zurückkommt, sieht die Liste.
  useEffect(() => () => setBlatt(null), [])
  return (
    <>
      {/* Nur ausgeblendet, damit halb getippter Text bleibt. React hält dabei die Effekte an: keine Tastenkürzel, kein
          Holen; beim Zurückkommen holt der Abschnitt frisch. */}
      <KeepAliveSection visible={kennung === null}>
        <TodoView
          {...props}
          vorAufgaben={<FreigabenAbschnitt onOeffnen={(k) => setBlatt({ kennung: k, rufe: todosRufe })} />}
        />
      </KeepAliveSection>
      {kennung !== null && <FreigabeView kennung={kennung} onZurueck={() => setBlatt(null)} />}
    </>
  )
}

/** VibeMind: die Todo-Seite, mit dem Schalter der VibeMind-App dazu die Freigaben aus Sales und ihr Blatt. */
export function TodoSeite({ todosRufe, ...props }: TodoSeiteProps) {
  return FREIGABEN_ENABLED ? <MitFreigaben todosRufe={todosRufe} {...props} /> : <TodoView {...props} />
}
