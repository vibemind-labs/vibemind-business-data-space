import { afterEach, expect, it, vi } from 'vitest';
import type { RpcHandlers } from './channels.js';
import { createRpcRoutes } from './router.js';

afterEach(() => { vi.restoreAllMocks(); });

async function scheitern(fehler: unknown) {
  const zeilen: string[] = [];
  vi.spyOn(console, 'error').mockImplementation((...teile) => { zeilen.push(teile.join(' ')); });
  const app = createRpcRoutes({ 'workspace:readFile': async () => { throw fehler; } } as unknown as RpcHandlers);
  const antwort = await app.request('/rpc/workspace:readFile', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: 'knowledge/x.md' }),
  });
  return { zeilen, status: antwort.status, koerper: await antwort.json() };
}
const enoent = (pfad: string) => Object.assign(new Error(`ENOENT: no such file or directory, lstat '${pfad}'`), { code: 'ENOENT' });

it.each([
  '/daten/knowledge/Mitschriften/Kurse/2026-12-28 Geheim.md',
  'C:\\daten\\knowledge\\Mitschriften\\Kurse\\2026-12-28 Geheim.md',
  '/daten/knowledge/_konflikte/mitschriften/Geheim.md',
  'knowledge/MITSCHRIFTEN/Anmerkungen/Geheim.md',
  'Mitschriften/Geheim.md',
])('nennt bei einer Mitschrift nur Kanal und Fehlercode, die Antwort bleibt ganz: %s', async (pfad) => {
  const fehler = enoent(pfad);
  const { zeilen, status, koerper } = await scheitern(fehler);
  expect(zeilen).toEqual(['[server] rpc workspace:readFile failed: ENOENT']);
  expect(status).toBe(500);
  expect(koerper).toEqual({ error: { code: 'internal', message: fehler.message } });
});

it('auch, wenn nur die Ursache den Pfad nennt, allein oder in einer Sammlung', async () => {
  const ursache = enoent('/daten/knowledge/Mitschriften/Kurse/Geheim.md');
  for (const cause of [ursache, new AggregateError([new Error('x'), ursache])]) {
    const { zeilen, koerper } = await scheitern(new Error('lesen gescheitert', { cause }));
    expect(zeilen).toEqual(['[server] rpc workspace:readFile failed: ENOENT']);
    expect(koerper).toEqual({ error: { code: 'internal', message: 'lesen gescheitert' } });
  }
});

it('ohne Fehlercode steht die Art des Fehlers da', async () => {
  expect((await scheitern(new TypeError('kaputt: knowledge/Mitschriften/Geheim.md'))).zeilen)
    .toEqual(['[server] rpc workspace:readFile failed: TypeError']);
  expect((await scheitern('kaputt: knowledge/Mitschriften/Geheim.md')).zeilen)
    .toEqual(['[server] rpc workspace:readFile failed: unknown']);
});

it.each([
  '/daten/knowledge/Notes/Plan.md',
  '/daten/knowledge/Notes/Mitschriften.md',
  '/daten/knowledge/Mitschriften-alt/Plan.md',
])('alles andere steht wie bisher da: %s', async (pfad) => {
  const fehler = new Error('oben', { cause: enoent(pfad) });
  expect((await scheitern(fehler)).zeilen).toEqual([
    `[server] rpc workspace:readFile failed: oben — cause: ENOENT ENOENT: no such file or directory, lstat '${pfad}'`,
  ]);
});
