// Modified for VibeMind (Flissel/rowboat vibemind): listServers shows entries
// only with their secret values hidden; connections still use the real ones.
// Errors thrown by listTools/executeTool carry no secret value of the entry
// the call ran with. Transports and the MCP client are recording fakes,
// nothing is connected.
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
    file: {} as Record<string, unknown>,
    spaces: {} as Record<string, unknown>,
    configFehler: null as unknown,
    connectFehler: null as Error | null,
    listFehler: null as Error | null,
    callFehler: null as Error | null,
    transports: [] as Array<{ target: string; headers?: Record<string, string> }>,
}));

vi.mock("../di/container.js", () => ({
    default: {
        resolve: (name: string) => {
            if (name !== "mcpConfigRepo") throw new Error(`unexpected resolve ${name}`);
            return {
                getConfig: async () => {
                    if (state.configFehler) throw state.configFehler;
                    return { mcpServers: state.file };
                },
            };
        },
    },
}));
vi.mock("../spaces/orgs.js", () => ({ spacesMcpServers: async () => state.spaces }));
vi.mock("@modelcontextprotocol/sdk/client/streamableHttp.js", () => ({
    StreamableHTTPClientTransport: class {
        constructor(url: URL, opts?: { requestInit?: { headers?: Record<string, string> } }) {
            state.transports.push({ target: url.href, headers: opts?.requestInit?.headers });
        }
        close() {}
    },
}));
vi.mock("@modelcontextprotocol/sdk/client/sse.js", () => ({
    SSEClientTransport: class {
        constructor(url: URL) {
            state.transports.push({ target: url.href });
        }
        close() {}
    },
}));
vi.mock("@modelcontextprotocol/sdk/client", () => ({
    Client: class {
        async connect() {
            if (state.connectFehler) throw state.connectFehler;
        }
        async close() {}
        async listTools() {
            if (state.listFehler) throw state.listFehler;
            return { tools: [] };
        }
        async callTool() {
            if (state.callFehler) throw state.callFehler;
            return { content: [] };
        }
    },
}));

const mcp = await import("./mcp.js");
const { cleanup, executeTool, listServers, listTools } = mcp;

const DATEI_HEADERS = { Authorization: "Bearer probe-wert-datei-bearer", "X-Api-Key": "probe-wert-datei-kopf" };
const SPACES_HEADERS = { authorization: "Bearer probe-wert-spaces-sitzung" };
const PROBEWERTE = [
    "probe-wert-datei-bearer",
    "probe-wert-datei-kopf",
    "probe-wert-pfad",
    "probe-wert-abfrage",
    "probe-wert-umgebung",
    "probe-wert-argument",
    "probe-wert-spaces-sitzung",
    "probe-wert-spaces-pfad",
];
const UNGUELTIG = "config/mcp.json is not valid JSON.";

// An error like the SDK's transport errors: a name, a numeric code, a cause
// and extra text-carrying fields.
function sdkFehler(message: string): Error {
    const err = new Error(message, { cause: new Error(`cause ${message}`) });
    err.name = "StreamableHTTPError";
    Object.assign(err, { code: 401, responseBody: message });
    return err;
}

async function gefangen(p: Promise<unknown>): Promise<Error & { code?: unknown; responseBody?: unknown }> {
    try {
        await p;
    } catch (error) {
        return error as Error & { code?: unknown };
    }
    throw new Error("expected a rejection");
}

function ohneProbewerte(err: Error, werte = PROBEWERTE): void {
    for (const wert of werte) {
        expect(err.message, wert).not.toContain(wert);
        expect(String(err.stack), wert).not.toContain(wert);
        expect(JSON.stringify(err), wert).not.toContain(wert);
    }
    expect(err.cause).toBeUndefined();
    expect((err as { responseBody?: unknown }).responseBody).toBeUndefined();
}

beforeEach(async () => {
    await cleanup();
    state.configFehler = null;
    state.connectFehler = null;
    state.listFehler = null;
    state.callFehler = null;
    state.transports = [];
    state.file = {
        datei: { type: "http", url: "https://h.example/probe-wert-pfad/mcp?k=probe-wert-abfrage", headers: DATEI_HEADERS },
        lokal: { command: "node", args: ["--key=probe-wert-argument"], env: { API_KEY: "probe-wert-umgebung" } },
    };
    state.spaces = {
        "space-org": { url: "https://spaces.example/probe-wert-spaces-pfad/mcp", headers: SPACES_HEADERS },
    };
});

describe("listServers hides secret values", () => {
    it("no probe value from mcp.json or a spaces entry; names, hosts and state stay", async () => {
        const text = JSON.stringify(await listServers());
        for (const wert of PROBEWERTE) {
            expect(text, wert).not.toContain(wert);
        }
        for (const sichtbar of [
            "datei", "lokal", "space-org",
            "Authorization", "X-Api-Key", "authorization", "API_KEY",
            "https://h.example", "https://spaces.example", '"command":"node"',
            '"state":"disconnected"',
        ]) {
            expect(text, sichtbar).toContain(sichtbar);
        }
    });

    it("after listServers, listTools still connects with the REAL headers", async () => {
        const vorher = structuredClone(state.file);
        await listServers();
        await listTools("datei");
        await listTools("space-org");
        expect(state.transports).toEqual([
            { target: "https://h.example/probe-wert-pfad/mcp?k=probe-wert-abfrage", headers: DATEI_HEADERS },
            { target: "https://spaces.example/probe-wert-spaces-pfad/mcp", headers: SPACES_HEADERS },
        ]);
        expect(state.file).toEqual(vorher);
        const liste = await listServers();
        expect(liste.mcpServers.datei.state).toBe("connected");
    });

    it("a stored connection error is shown without the value", async () => {
        state.connectFehler = new Error("401 for Bearer probe-wert-datei-bearer at https://h.example/probe-wert-pfad/mcp?k=probe-wert-abfrage");
        await expect(listTools("datei")).rejects.toThrow();
        const liste = await listServers();
        expect(liste.mcpServers.datei.state).toBe("error");
        const fehler = liste.mcpServers.datei.error ?? "";
        expect(fehler).toContain("401 for");
        for (const wert of PROBEWERTE) {
            expect(fehler, wert).not.toContain(wert);
        }
    });
});

describe("errors are cleaned at the source", () => {
    it("connection error: the thrown error carries no value in message or stack, no cause, keeps name and code", async () => {
        state.connectFehler = sdkFehler("401 Bearer probe-wert-datei-bearer at https://h.example/probe-wert-pfad/mcp");
        for (const aufruf of [() => listTools("datei"), () => executeTool("datei", "x", {})]) {
            const err = await gefangen(aufruf());
            expect(err).toBeInstanceOf(Error);
            expect(err.message).toBe("401 [hidden] at https://h.example/[hidden]/mcp");
            expect(err.name).toBe("StreamableHTTPError");
            expect(err.code).toBe(401);
            ohneProbewerte(err);
        }
    });

    it("client.listTools throws with the value: same", async () => {
        state.listFehler = sdkFehler("list failed for authorization Bearer probe-wert-spaces-sitzung");
        const err = await gefangen(listTools("space-org"));
        expect(err.message).toContain("list failed");
        expect(err.name).toBe("StreamableHTTPError");
        ohneProbewerte(err);
    });

    it("client.callTool throws with the value: same", async () => {
        state.callFehler = sdkFehler("call failed: probe-wert-datei-kopf");
        const err = await gefangen(executeTool("datei", "x", {}));
        expect(err.message).toContain("call failed");
        ohneProbewerte(err);
    });

    it("a non-Error rejection becomes an Error without the value", async () => {
        state.callFehler = "probe-wert-datei-bearer" as unknown as Error;
        const err = await gefangen(executeTool("datei", "x", {}));
        expect(err).toBeInstanceOf(Error);
        ohneProbewerte(err);
    });

    it.each([
        ["changed to a new value", () => {
            state.file = { ...state.file, datei: { url: "https://h.example/mcp", headers: { Authorization: "Bearer probe-wert-neu-gedreht" } } };
        }],
        ["removed", () => {
            const { datei: _weg, ...rest } = state.file;
            state.file = rest;
        }],
    ])("entry %s after a failed call: neither the thrown text nor listServers holds the old value", async (_label, aendern) => {
        state.connectFehler = new Error("401 for Bearer probe-wert-datei-bearer");
        const err = await gefangen(listTools("datei"));
        ohneProbewerte(err);
        aendern();
        state.connectFehler = null;
        expect(JSON.stringify(await listServers())).not.toContain("probe-wert-datei-bearer");
    });

    it("errors raised before connecting stay as they are", async () => {
        await expect(listTools("fehlt")).rejects.toThrow("MCP server fehlt not found");
    });
});

describe("unreadable mcp.json", () => {
    function kaputtesJson(): SyntaxError {
        try {
            JSON.parse('{"mcpServers": {"x": {"url": "https://h.example", "headers": {"A": probe-wert-dateistueck}}}}');
        } catch (error) {
            return error as SyntaxError;
        }
        throw new Error("expected a SyntaxError");
    }

    it("a SyntaxError becomes the fixed text, without a piece of the file", async () => {
        const original = kaputtesJson();
        expect(original).toBeInstanceOf(SyntaxError);
        state.configFehler = original;
        for (const aufruf of [() => listServers(), () => listTools("datei"), () => executeTool("datei", "x", {})]) {
            const err = await gefangen(aufruf());
            expect(err.message).toBe(UNGUELTIG);
            expect(String(err.stack)).not.toContain("probe-wert");
            expect(err.cause).toBeUndefined();
        }
    });

    it("other config errors pass through unchanged", async () => {
        const enoent = Object.assign(new Error("ENOENT: no such file"), { code: "ENOENT" });
        state.configFehler = enoent;
        await expect(listServers()).rejects.toBe(enoent);
    });

    it("fehlertextOhneGeheimes is gone", () => {
        expect("fehlertextOhneGeheimes" in mcp).toBe(false);
    });
});
