// Modified for VibeMind (Flissel/rowboat vibemind): new test. A legacy run of
// an agent that must not see Mitschriften gets the same rule (runs:create
// takes any agent id). No model: the pending tool call runs before one is asked.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, expect, it, vi } from "vitest";

const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "engine-ms-")));
process.env.ROWBOAT_WORKDIR = root;
vi.mock("../../models/models.js", async (original) => ({
    ...(await original<typeof import("../../models/models.js")>()),
    createLanguageModel: () => ({}),
}));
vi.mock("../../models/defaults.js", async (original) => ({
    ...(await original<typeof import("../../models/defaults.js")>()),
    resolveProviderConfig: async () => ({}),
}));

const NOTE = "knowledge/Mitschriften/Kurse/a.md";
fs.mkdirSync(path.dirname(path.join(root, NOTE)), { recursive: true });
fs.writeFileSync(path.join(root, NOTE), "Musterfirma\n");

const { AgentState, streamAgent } = await import("./engine.js");

afterAll(() => {
    fs.rmSync(root, { recursive: true, force: true });
});

async function readNoteAs(agentName: string): Promise<string> {
    const state = new AgentState();
    state.agentName = agentName;
    state.runModel = "m";
    state.runProvider = "p";
    state.ingest({
        runId: "r1",
        messageId: "m1",
        type: "message",
        message: {
            role: "assistant",
            content: [{ type: "tool-call", toolCallId: "t1", toolName: "file-readText", arguments: { path: NOTE } }],
        },
        subflow: [],
    });
    const events = streamAgent({
        state,
        runId: "r1",
        signal: new AbortController().signal,
        idGenerator: { next: async () => "id" },
    } as unknown as Parameters<typeof streamAgent>[0]);
    for await (const event of events) {
        if (event.type === "tool-result") return JSON.stringify(event.result);
    }
    throw new Error("no tool result");
}

it("refuses the note for the graph, curation and tagging agents, not for a task the user set up", async () => {
    for (const name of ["note_creation", "note_curation", "note_tagging_agent"]) {
        const result = await readNoteAs(name);
        expect(result, name).toMatch(/closed to this background run/);
        expect(result, name).not.toContain("Musterfirma");
    }
    expect(await readNoteAs("background-task-agent")).toContain("Musterfirma");
});
