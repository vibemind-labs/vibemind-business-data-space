import { expect, it } from 'vitest'
import { appNavigationTools } from './app.js'
import { skill } from '../../assembly/skills/app-navigation/skill.js'

const tool = appNavigationTools['app-navigation']
type Lauf = (input: { action: string; view?: string }) => Promise<Record<string, unknown>>

it('open-view kennt den Kalender und sagt, wo er zu sehen ist', async () => {
  const laufen = (tool as unknown as { execute: Lauf }).execute
  expect(await laufen({ action: 'open-view', view: 'kalender' })).toEqual({
    success: true, action: 'open-view', view: 'kalender', note: 'Only visible inside the VibeMind app.',
  })
  expect(await laufen({ action: 'open-view', view: 'meetings' })).toEqual({ success: true, action: 'open-view', view: 'meetings' })
  const schema = (tool as unknown as { inputSchema: { safeParse(v: unknown): { success: boolean } } }).inputSchema
  expect(schema.safeParse({ action: 'open-view', view: 'kalender' }).success).toBe(true)
  expect(schema.safeParse({ action: 'open-view', view: 'kalenda' }).success).toBe(false)
  expect(skill).toContain('| kalender')
})
