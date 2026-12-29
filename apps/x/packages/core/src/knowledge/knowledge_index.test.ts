// Modified for VibeMind (Flissel/rowboat vibemind): new test, the index leaves out every folder named Mitschriften.
import fs from 'node:fs/promises';
import nodeFs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import git from 'isomorphic-git';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let tmpDir: string;
let k: string;

beforeEach(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'rowboat-ki-test-'));
  k = path.join(tmpDir, 'workspace', 'knowledge');
  process.env.ROWBOAT_WORKDIR = path.join(tmpDir, 'workspace');
  vi.resetModules();
  // Repo vor dem Import anlegen, siehe version_history.test.ts.
  await fs.mkdir(k, { recursive: true });
  await git.init({ fs: nodeFs, dir: k });
});
afterEach(async () => {
  delete process.env.ROWBOAT_WORKDIR;
  vi.resetModules();
  await fs.rm(tmpDir, { recursive: true, force: true });
});

async function note(rel: string) {
  const file = path.join(k, rel);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `# Titel ${rel}\n`);
}

describe('buildKnowledgeIndex', () => {
  it('übergeht Mitschriften in jeder Tiefe und ohne Groß-/Kleinschreibung, der Rest bleibt', async () => {
    await note('Mitschriften/Kurse/a.md');
    await note('Mitschriften/Anmerkungen/b.md');
    await note('_konflikte/Mitschriften/Kurse/c.md');
    await note('Archiv/mitschriften/d.md');
    await note('Themen/x.md');
    await note('Themen/Mitschriften.md');
    const { buildKnowledgeIndex, formatIndexForPrompt } = await import('./knowledge_index.js');
    const index = buildKnowledgeIndex();
    expect(index.other.map((n) => n.file.split(path.sep).join('/')).sort()).toEqual(['Themen/Mitschriften.md', 'Themen/x.md']);
    expect([...index.people, ...index.organizations, ...index.projects, ...index.topics]).toEqual([]);
    expect(formatIndexForPrompt(index)).not.toMatch(/Kurse|Anmerkungen|_konflikte|Archiv/);
  });
});
