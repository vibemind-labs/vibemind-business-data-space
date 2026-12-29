// Modified for VibeMind (Flissel/rowboat vibemind): new module. Notes about
// recorded meetings (written by a VibeMind job) and the user's own remarks on
// them live in folders named Mitschriften. Background runs leave them out:
// their titles, paths and text would otherwise reach a model unasked.

import path from 'path';
import { WorkDir } from '../config/config.js';

const FOLDER = 'mitschriften';

// True when any segment of the path below knowledge/ is the folder, at any
// depth (_konflikte/Mitschriften/... too) and in any letter case.
export function isMitschriftenPath(absPath: string): boolean {
    return path.relative(path.join(WorkDir, 'knowledge'), absPath)
        .split(path.sep)
        .some((segment) => segment.toLowerCase() === FOLDER);
}
