// Modified for VibeMind (Flissel/rowboat vibemind): new module (ticket #330, Task 17); human presence by origin (unattended, currentHumanPresent).
// Which kind of key authenticated the request a handler is running for. The auth middleware
// (server.ts) runs the rest of the request inside runWithAuth; handlers read currentAuthKind().
// Outside a request (a direct call) it is null, which callers treat like a scoped key (fail closed).
// Human presence by origin: the context also records whether the caller announced itself as a
// program (x-rowboat-human: absent). currentHumanPresent() is the one rule for whether the runs a
// caller starts are attended and whether its answers are the human's.
import { AsyncLocalStorage } from 'node:async_hooks';

export type AuthKind = 'owner' | 'scoped';

interface AuthContext {
  kind: AuthKind;
  unattended: boolean;
}

const storage = new AsyncLocalStorage<AuthContext>();

export function runWithAuth<T>(kind: AuthKind, fn: () => T, opts?: { unattended?: boolean }): T {
  return storage.run({ kind, unattended: opts?.unattended === true }, fn);
}

export function currentAuthKind(): AuthKind | null {
  return storage.getStore()?.kind ?? null;
}

// A human is present only behind the owner key that did not announce itself as a program.
// Outside a request: false (fail closed).
export function currentHumanPresent(): boolean {
  const ctx = storage.getStore();
  return ctx !== undefined && ctx.kind === 'owner' && !ctx.unattended;
}
