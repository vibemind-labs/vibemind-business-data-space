// Modified for VibeMind (Flissel/rowboat vibemind): new test, background runs leave Mitschriften alone.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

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

// Eine Notizart darf den Ordner auch dann nicht öffnen, wenn sie ihn nennt.
fs.mkdirSync(path.join(root, 'config'), { recursive: true });
fs.writeFileSync(path.join(root, 'config', 'notes.json'), JSON.stringify(
  ['People', 'Mitschriften'].map((folder) => ({ type: folder, folder, template: '', extractionGuide: '' })),
));

// Ohne Modell: die Vorbereitung schreibt ihre Notiz dann ohne Kurzfassung.
vi.mock('../models/defaults.js', async (original) => ({
  ...(await original<typeof import('../models/defaults.js')>()),
  getMeetingNotesModel: async () => { throw new Error('kein Modell'); },
}));

const { scanDirectoryRecursive } = await import('./inline_tasks.js');
const { getFilesToProcess } = await import('./graph_state.js');
const { getUntaggedNotes } = await import('./tag_notes.js');
const { findCurationCandidates } = await import('./build_graph.js');
const { generateAndWritePrep } = await import('./meeting_prep_brief.js');
const liveNotes = await import('./live-note/fileops.js');

function write(rel: string, text: string): string {
  const abs = path.join(knowledge, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, text);
  return abs;
}
const relative = (files: string[]) => files.map((f) => path.relative(knowledge, f).split(path.sep).join('/')).sort();

afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('Hintergrundläufe übergehen Mitschriften und Anmerkungen', () => {
  it('Aufgaben-Lauf (inline tasks)', () => {
    const rels = scanDirectoryRecursive(knowledge).map((f) => path.relative(knowledge, f).split(path.sep).join('/'));
    expect(rels).toEqual(['Themen/x.md']);
  });

  it('Vorlagen des Graphen', () => {
    expect(relative(getFilesToProcess(knowledge, { processedFiles: {}, lastBuildTime: '' }))).toEqual(['Themen/x.md']);
  });

  it('Vorlagen des Verschlagwortens, auch wenn eine Notizart den Ordner nennt', () => {
    const neu = ['Mitschriften/Kurse/ohne-kopf.md', 'People/mitschriften/ohne-kopf.md', 'People/p.md'].map((rel) => write(rel, '# N\n'));
    try {
      expect(relative(getUntaggedNotes({ processedFiles: {}, lastRunTime: '' }))).toEqual(['People/p.md']);
    } finally {
      for (const abs of neu) fs.rmSync(abs);
    }
  });

  it('Kandidaten des Aufräumens', () => {
    const viel = `# N\n${Array.from({ length: 10 }, (_, i) => `- **2026-10-${i + 10}** met`).join('\n')}\n`;
    const neu = ['People/Mitschriften/n.md', 'People/p.md'].map((rel) => write(rel, viel));
    try {
      expect(relative(findCurationCandidates().map((c) => c.path))).toEqual(['People/p.md']);
    } finally {
      for (const abs of neu) fs.rmSync(abs);
    }
  });

  it('Terminvorbereitung nimmt keine Mitschrift als letztes Treffen', async () => {
    const treffen = (wort: string, tag: string) => `---\ntitle: Jour fixe\ndate: "${tag}"\n---\n## Action items\n- ${wort}\n`;
    const neu = [
      write('Meetings/a/offen.md', treffen('offenes', '2026-10-01')),
      write('Meetings/a/Mitschriften/n.md', treffen('geheimes', '2026-10-02')),
    ];
    try {
      const prep = await generateAndWritePrep(JSON.stringify({
        summary: 'Jour fixe', start: { dateTime: '2026-10-05T10:00:00Z' }, attendees: [{ email: 'gast@example.com' }],
      }));
      const text = fs.readFileSync(path.join(root, prep!.path), 'utf8');
      expect(text).toContain('offenes');
      expect(text).not.toContain('geheimes');
    } finally {
      for (const abs of neu) fs.rmSync(abs);
    }
  });

  it('Live-Notizen: Anlegen wird abgelehnt, die Datei bleibt unverändert', async () => {
    const live = { objective: 'beobachten', active: true };
    for (const [rel, text] of Object.entries(GESPERRT)) {
      await expect(liveNotes.setLiveNote(rel, live)).rejects.toThrow('Eine Mitschrift oder Anmerkung kann keine Live-Notiz sein.');
      expect(fs.readFileSync(path.join(knowledge, rel), 'utf8')).toBe(text);
    }
    const offen = write('Themen/neu.md', '# Neu\n');
    try {
      await liveNotes.setLiveNote('Themen/neu.md', live);
      expect((await liveNotes.fetchLiveNote('Themen/neu.md'))?.objective).toBe('beobachten');
    } finally {
      fs.rmSync(offen);
    }
  });

  it('Live-Notizen: Zeitplan, Ereignisse, Start und Liste laden sie nicht', async () => {
    for (const rel of Object.keys(GESPERRT)) {
      expect(await liveNotes.fetchLiveNote(rel)).toBeNull();
    }
    expect(await liveNotes.fetchLiveNote('Themen/x.md')).not.toBeNull();
    expect((await liveNotes.listLiveNotes()).map((n) => n.path)).toEqual(['knowledge/Themen/x.md']);
  });
});
