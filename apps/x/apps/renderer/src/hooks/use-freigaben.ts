import type { ipc } from '@x/shared'
import { useSalesListe, type ListenAnschluss } from '@/hooks/use-sales-liste'

const FREIGABEN: ListenAnschluss<ipc.FreigabeEintrag> = {
  holen: () => window.ipc.invoke('freigaben:liste', null),
  standHoeren: (melde) => window.ipc.on('freigaben:stand', (e) => melde(e.stand)),
}

/** Was in Sales auf Freigabe wartet. */
export const useFreigaben = () => useSalesListe(FREIGABEN)
