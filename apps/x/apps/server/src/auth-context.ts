// Modified for VibeMind (Flissel/rowboat vibemind): new module (ticket #330, Task 17); active brand of the owner request (currentOrganisation).
// Which kind of key authenticated the request a handler is running for. The auth middleware
// (server.ts) runs the rest of the request inside runWithAuth; handlers read currentAuthKind().
// Outside a request (a direct call) it is null, which callers treat like a scoped key (fail closed).
import { AsyncLocalStorage } from 'node:async_hooks';

export type AuthKind = 'owner' | 'scoped';

// pathPrefixes: the folders a scoped key's file channels are limited to
// (path-scope.ts); absent for every key without such a list.
// organisation (VibeMind, active brand): the validated header
// x-vibemind-organisation of a full owner-key request (server.ts); absent otherwise.
export interface AuthScope {
  pathPrefixes?: readonly string[];
  organisation?: string;
}

interface AuthStore {
  kind: AuthKind;
  pathPrefixes?: readonly string[];
  organisation?: string;
}

const storage = new AsyncLocalStorage<AuthStore>();

export function runWithAuth<T>(kind: AuthKind, fn: () => T, scope?: AuthScope): T {
  const store: AuthStore = { kind };
  if (scope?.pathPrefixes) store.pathPrefixes = [...scope.pathPrefixes];
  if (scope?.organisation) store.organisation = scope.organisation;
  return storage.run(store, fn);
}

export function currentAuthKind(): AuthKind | null {
  return storage.getStore()?.kind ?? null;
}

/** The path limit of the key this request runs for, or null when it has none. */
export function currentPathPrefixes(): readonly string[] | null {
  return storage.getStore()?.pathPrefixes ?? null;
}

/**
 * The active brand the full owner key sent with this request, or null. Only the
 * owner key carries one: a restricted caller never does, whatever was passed.
 */
export function currentOrganisation(): string | null {
  const store = storage.getStore();
  return store?.kind === 'owner' ? store.organisation ?? null : null;
}
