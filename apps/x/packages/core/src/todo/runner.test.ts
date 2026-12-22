// Modified for VibeMind (Flissel/rowboat vibemind): runTodoItem forwards an
// explicit humanAvailable into the session config (built-in browser lock).
import { beforeEach, describe, expect, it, vi } from "vitest";

type Listener = (event: { turnId: string; event: { type: string } }) => void;

const sent: Array<Record<string, unknown>> = [];
let listener: Listener | null = null;

const fakeSessions = {
    createSession: async () => "s1",
    getSession: async () => ({}),
    sendMessage: async (_sessionId: string, _message: unknown, config: Record<string, unknown>) => {
        sent.push(config);
        // Settle immediately so the runner does not wait for a real turn.
        listener?.({ turnId: "t1", event: { type: "turn_cancelled" } });
        return { turnId: "t1" };
    },
};
const fakeTurnEventBus = {
    subscribeAll: (fn: Listener) => {
        listener = fn;
        return () => {
            listener = null;
        };
    },
};

// The runner resolves sessions and the turn event bus lazily from the DI
// container; this is the seam.
vi.mock("../di/lazy-resolve.js", () => ({
    lazyResolve: async (name: string) => {
        if (name === "sessions") return fakeSessions;
        if (name === "turnEventBus") return fakeTurnEventBus;
        throw new Error(`unexpected dependency: ${name}`);
    },
}));
vi.mock("./fileops.js", () => ({
    TODO_REL_PATH: "todo.md",
    normalizeKey: (key: string) => key,
    findItem: async (key: string) => ({
        item: { key, text: key, checked: false, proposed: false, receipts: [], children: [] },
        parent: undefined,
    }),
    getItem: async () => null,
    attachReceipt: async () => undefined,
    setChecked: async () => undefined,
}));
vi.mock("./session-index.js", () => ({
    getSessionId: async () => null,
    setSessionId: async () => undefined,
}));
vi.mock("../application/notification/notifier.js", () => ({ notifyIfEnabled: async () => undefined }));
vi.mock("../models/defaults.js", () => ({
    getDefaultModelAndProvider: async () => ({ provider: "fake", model: "m" }),
}));
vi.mock("../runtime/assembly/headless.js", () => ({ assistantText: () => null }));
vi.mock("../runtime/turns/bridges/real-agent-resolver.js", () => ({ ASK_HUMAN_TOOL: "ask-human" }));

const { runTodoItem } = await import("./runner.js");

beforeEach(() => {
    sent.length = 0;
    listener = null;
});

describe("runTodoItem attendance", () => {
    it("forwards humanAvailable: false into the session config", async () => {
        const result = await runTodoItem("@rowboat summarize X", undefined, { humanAvailable: false });
        expect(result.turnId).toBe("t1");
        expect(sent).toHaveLength(1);
        expect(sent[0].humanAvailable).toBe(false);
        expect(sent[0]).toMatchObject({ useCase: "todo_item_agent", subUseCase: "manual", autoPermission: true });
    });

    it("leaves the config without humanAvailable when not given (default path unchanged)", async () => {
        await runTodoItem("@rowboat summarize Y");
        expect(sent).toHaveLength(1);
        expect(sent[0]).not.toHaveProperty("humanAvailable");
    });
});
