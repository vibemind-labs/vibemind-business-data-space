// Modified for VibeMind (Flissel/rowboat vibemind): new test module — the
// built-in shell (executeCommand) only in runs with a human or in children of
// a desktop chat.
import { describe, expect, it } from "vitest";
import { offeredInShellLockedTurn, shellLockedTurn } from "./shell-lock.js";

describe("shellLockedTurn", () => {
    const cases: Array<[string, Parameters<typeof shellLockedTurn>[0], boolean]> = [
        ["channel run (with a human flag, in a session)", { channel: true, sessionId: "s1", humanAvailable: true, sandboxExempt: false }, true],
        ["channel run without a session, even if marked exempt", { channel: true, sessionId: null, humanAvailable: false, sandboxExempt: true }, true],
        ["headless run without a session and without a human", { channel: false, sessionId: null, humanAvailable: false, sandboxExempt: false }, true],
        ["session run without a human (code session, to-do run)", { channel: false, sessionId: "s1", humanAvailable: false, sandboxExempt: false }, true],
        ["session run without a human, exempt flag alone does not unlock it", { channel: false, sessionId: "s1", humanAvailable: false, sandboxExempt: true }, true],
        ["child of a desktop chat", { channel: false, sessionId: null, humanAvailable: false, sandboxExempt: true }, false],
        ["attended chat", { channel: false, sessionId: "s1", humanAvailable: true, sandboxExempt: false }, false],
    ];

    for (const [label, input, locked] of cases) {
        it(`${label}: ${locked ? "locked" : "not locked"}`, () => {
            expect(shellLockedTurn(input)).toBe(locked);
        });
    }
});

describe("offeredInShellLockedTurn", () => {
    it("withholds the built-in executeCommand", () => {
        expect(offeredInShellLockedTurn({ toolId: "builtin:executeCommand", name: "executeCommand" })).toBe(false);
    });

    it("keeps every other builtin", () => {
        expect(offeredInShellLockedTurn({ toolId: "builtin:file-grep", name: "file-grep" })).toBe(true);
        expect(offeredInShellLockedTurn({ toolId: "builtin:code_agent_run", name: "code_agent_run" })).toBe(true);
    });

    it("an MCP tool named executeCommand is not the built-in one and stays", () => {
        expect(offeredInShellLockedTurn({ toolId: "mcp:some-server:executeCommand", name: "executeCommand" })).toBe(true);
    });
});
