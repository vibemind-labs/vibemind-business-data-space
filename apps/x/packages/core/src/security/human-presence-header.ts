// Modified for VibeMind (Flissel/rowboat vibemind): new module (human presence by origin).
// A caller announces itself as a program with this header (apps/server
// server.ts): its runs are unattended and its answers delegated, whatever key
// it holds. Main sends it on calls it forwards for an "embed-agent" origin.
// A leaf with no imports on purpose: the server's auth middleware reads it
// without loading the core (restricted-principal.ts re-exports both values).
export const HUMAN_ABSENT_HEADER = "x-rowboat-human";
export const HUMAN_ABSENT_VALUE = "absent";
