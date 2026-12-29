// Modified for VibeMind (Flissel/rowboat vibemind): new test, background runs leave Mitschriften alone.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

// WorkDir is read from the env at module load — set it before importing.
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mitschriften-scan-')));
process.env.ROWBOAT_WORKDIR = root;
const knowledge = path.join(root, 'knowledge');

const TASK = '```task\n{"instruction":"x"}\n```\n';
// Beide Notizsorten, jeweils mit den Auslösern beider Läufe.
const notiz = (zeile: string) => `---\n${zeile}\nlive_note: true\nlive:\n  objective: watch\n  active: true\n---\n# T\n${TASK}`;
const GESPERRT = {
  'Mitschriften/Kurse/a.md': notiz('erzeugt_von: rowboat-mitschriften'),
  'Mitschriften/Anmerkungen/b.md': notiz('mitschrift: 00000000-0000-4000-8000-000000000001'),
  '_konflikte/mitschriften/Kurse/c.md': notiz('erzeugt_von: rowboat-mitschriften'),
};
for (const [rel, text] of Object.entries({ ...GESPERRT, 'Themen/x.md': notiz('art: frei') })) {
  fs.mkdirSync(path.dirname(path.join(knowledge, rel)), { recursive: true });
  fs.writeFileSync(path.join(knowledge, rel), text);
}

const { scanDirectoryRecursive } = await import('./inline_tasks.js');
const liveNotes = await import('./live-note/fileops.js');

afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('Hintergrundläufe übergehen Mitschriften und Anmerkungen', () => {
  it('Aufgaben-Lauf (inline tasks)', () => {
    const rels = scanDirectoryRecursive(knowledge).map((f) => path.relative(knowledge, f).split(path.sep).join('/'));
    expect(rels).toEqual(['Themen/x.md']);
  });

  it('Live-Notizen: Zeitplan, Ereignisse, Start und Liste laden sie nicht', async () => {
    for (const rel of Object.keys(GESPERRT)) {
      expect(await liveNotes.fetchLiveNote(rel)).toBeNull();
    }
    expect(await liveNotes.fetchLiveNote('Themen/x.md')).not.toBeNull();
    expect((await liveNotes.listLiveNotes()).map((n) => n.path)).toEqual(['knowledge/Themen/x.md']);
  });
});
