// Modified for VibeMind (Flissel/rowboat vibemind): new test. The four runs
// the user never asks for start with the Mitschriften lock. No model: the
// headless runner is replaced and records what it is given.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ms-aufrufer-')));
process.env.ROWBOAT_WORKDIR = root;

const started = vi.hoisted(() => [] as Array<{ agentId?: string; sandbox?: unknown }>);
vi.mock('../runtime/assembly/headless-app.js', () => ({
  runWhenPossible: async (options: { agentId?: string; sandbox?: unknown }) => {
    started.push(options);
    return { turnId: 't', state: {}, outcome: { status: 'completed' }, summary: null };
  },
  toolInputPaths: () => new Set<string>(),
}));
vi.mock('../models/defaults.js', async (original) => ({
  ...(await original<typeof import('../models/defaults.js')>()),
  getKgModel: async () => ({ provider: 'p', model: 'm' }),
}));
vi.mock('../services/service_logger.js', () => ({
  serviceLogger: { startRun: async () => ({ service: 's', runId: 'r', startedAt: 0 }), log: async () => undefined },
}));
vi.mock('./version_history.js', async (original) => ({
  ...(await original<typeof import('./version_history.js')>()),
  commitAll: async () => undefined,
}));

function write(rel: string, text: string) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

const { buildGraph, curateNotes } = await import('./build_graph.js');
const { processUntaggedNotes } = await import('./tag_notes.js');
const { processAgentNotes } = await import('./agent_notes.js');

beforeEach(() => {
  started.length = 0;
});
afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

const gesperrt = (agentId: string) => [expect.objectContaining({ agentId, sandbox: { hideMitschriften: true } })];

it('Graph', async () => {
  write('knowledge/Meetings/rowboat/m.md', '# Treffen\n');
  await buildGraph(path.join(root, 'knowledge', 'Meetings', 'rowboat'));
  expect(started).toEqual(gesperrt('note_creation'));
});

it('Aufräumen', async () => {
  write('knowledge/People/A.md', `---\nx: y\n---\n# A\n${Array.from({ length: 10 }, (_, i) => `- **2026-10-${i + 10}** met`).join('\n')}\n`);
  await curateNotes();
  expect(started).toEqual(gesperrt('note_curation'));
});

it('Verschlagworten', async () => {
  write('knowledge/Topics/T.md', '# T\nohne Kopf\n');
  await processUntaggedNotes();
  expect(started).toEqual(gesperrt('note_tagging_agent'));
});

it('Agent Notes, mit seinem eigenen Ordner', async () => {
  write('config/user.json', JSON.stringify({ email: 'betreiber@example.com' }));
  write('knowledge/Agent Notes/inbox.md', '- mag kurze Texte\n');
  await processAgentNotes();
  expect(started).toEqual([expect.objectContaining({
    agentId: 'agent_notes_agent',
    sandbox: { ownDirs: ['knowledge/Agent Notes/'], hideMitschriften: true },
  })]);
});
