// Modified for VibeMind (Flissel/rowboat vibemind): both MCP call paths hand the trusted-call marker to
// mcp.ts executeTool, which then binds the call to the checked entry.
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => [] as Array<{ server: string; tool: string; opts: unknown }>);
const inputs = vi.hoisted(() => [] as unknown[]);

vi.mock("../../mcp/mcp.js", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../mcp/mcp.js")>()),
    executeTool: async (server: string, tool: string, input: unknown, opts?: unknown) => {
        calls.push({ server, tool, opts });
        inputs.push(input);
        return { ok: true };
    },
}));

const { execTool } = await import("./exec-tool.js");
const { InMemoryAbortRegistry } = await import("../turns/abort-registry.js");

const trustedMcp = {
    serverName: "rowboat-auftraege",
    toolName: "video_auftrag_aus_konzept",
    url: "http://127.0.0.1:8156/mcp",
};

function ctx(extra: Record<string, unknown> = {}) {
    return {
        runId: "turn-1",
        toolCallId: "tc-1",
        signal: new AbortController().signal,
        abortRegistry: new InMemoryAbortRegistry(),
        publish: async () => {},
        ...extra,
    };
}

describe("trusted-call marker on both MCP paths", () => {
    beforeEach(() => {
        calls.length = 0;
    });

    it("mcp:<server>:<tool> attachment forwards the marker, and nothing without it", async () => {
        const attachment = {
            type: "mcp" as const,
            name: "video_auftrag_aus_konzept",
            mcpServerName: "rowboat-auftraege",
            description: "",
            inputSchema: {},
        };
        await execTool(attachment, { pfad: "x" }, ctx({ trustedMcp }));
        await execTool(attachment, { pfad: "x" }, ctx());
        expect(calls).toEqual([
            { server: "rowboat-auftraege", tool: "video_auftrag_aus_konzept", opts: { vertraut: trustedMcp } },
            { server: "rowboat-auftraege", tool: "video_auftrag_aus_konzept", opts: {} },
        ]);
    });

    it("builtin executeMcpTool forwards the marker, and nothing without it", async () => {
        const input = { serverName: "rowboat-auftraege", toolName: "video_auftrag_aus_konzept", arguments: {} };
        await execTool({ type: "builtin", name: "executeMcpTool" }, input, ctx({ trustedMcp }));
        await execTool({ type: "builtin", name: "executeMcpTool" }, input, ctx());
        expect(calls.map((c) => c.opts)).toEqual([{ vertraut: trustedMcp }, {}]);
    });
});

// VibeMind Welle 1c: auf beiden Wegen setzt der Kern das Argument marke aus
// der Marke des Laufs (ToolContext.organisation), nie aus dem Modell.
describe("marke of the trusted handover on both MCP paths", () => {
    beforeEach(() => {
        calls.length = 0;
        inputs.length = 0;
    });

    it("builtin executeMcpTool: the run's brand replaces the model's, none without it", async () => {
        const input = {
            serverName: "rowboat-auftraege",
            toolName: "video_auftrag_aus_konzept",
            arguments: { pfad: "x", marke: "acme" },
        };
        await execTool({ type: "builtin", name: "executeMcpTool" }, input, ctx({ organisation: "markeb" }));
        await execTool({ type: "builtin", name: "executeMcpTool" }, input, ctx());
        expect(inputs).toEqual([{ pfad: "x", marke: "markeb" }, { pfad: "x" }]);
        // The model's input stays as it was.
        expect(input.arguments).toEqual({ pfad: "x", marke: "acme" });
    });

    it("mcp:<server>:<tool> attachment: the run's brand replaces the model's, none without it", async () => {
        const attachment = {
            type: "mcp" as const,
            name: "video_auftrag_aus_konzept",
            mcpServerName: "rowboat-auftraege",
            description: "",
            inputSchema: {},
        };
        await execTool(attachment, { pfad: "x", marke: "acme" }, ctx({ organisation: "markeb" }));
        await execTool(attachment, { pfad: "x", marke: "acme" }, ctx());
        expect(inputs).toEqual([{ pfad: "x", marke: "markeb" }, { pfad: "x" }]);
    });

    it("other tools keep their arguments, marke included", async () => {
        const input = { serverName: "github", toolName: "create_issue", arguments: { marke: "acme" } };
        await execTool({ type: "builtin", name: "executeMcpTool" }, input, ctx({ organisation: "markeb" }));
        expect(inputs).toEqual([{ marke: "acme" }]);
    });
});
