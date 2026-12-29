// Modified for VibeMind (Flissel/rowboat vibemind): new module. Notes about
// recorded meetings (written by a VibeMind job) and the user's own remarks on
// them live in folders named Mitschriften. Background runs leave them out:
// their titles, paths and text would otherwise reach a model unasked.

import path from 'path';
import { WorkDir } from '../config/config.js';

const FOLDER = 'mitschriften';

// Registry names of the runs the user never asks for: graph building, curation,
// tagging and Agent Notes. Their file tools are closed to the folder as well (the
// callers set sandbox.hideMitschriften, see runtime/tools/headless-sandbox.ts).
export const AGENTS_WITHOUT_MITSCHRIFTEN: ReadonlySet<string> = new Set([
    'note_creation',
    'note_curation',
    'note_tagging_agent',
    'agent_notes_agent',
]);

// True when any segment of the path below knowledgeDir is the folder, at any
// depth (_konflikte/Mitschriften/... too) and in any letter case.
export function isMitschriftenUnder(knowledgeDir: string, absPath: string): boolean {
    return path.relative(knowledgeDir, absPath)
        .split(path.sep)
        .some((segment) => segment.toLowerCase() === FOLDER);
}

// Same, against the live workspace (background scanners).
export function isMitschriftenPath(absPath: string): boolean {
    return isMitschriftenUnder(path.join(WorkDir, 'knowledge'), absPath);
}
