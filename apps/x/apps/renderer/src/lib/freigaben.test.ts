import { expect, it } from 'vitest'
import { gateEmailView } from './email-gate'
import { todosRufZaehlen } from './freigaben'

it('jeder Weg zu „Todos" zählt', () => {
  expect(todosRufZaehlen(0, { type: 'home' })).toBe(1)
  expect(todosRufZaehlen(4, { type: 'home' })).toBe(5)
})

it('andere Ziele zählen nicht, auch nicht die abgeschaltete E-Mail-Ansicht, die nur ersatzweise auf „Todos" landet', () => {
  const email = { type: 'email' }
  expect(gateEmailView(email, false)).toEqual({ type: 'home' })
  for (const ziel of [email, { type: 'chat' }, { type: 'kalender' }, { type: 'file' }]) expect(todosRufZaehlen(3, ziel)).toBe(3)
})
