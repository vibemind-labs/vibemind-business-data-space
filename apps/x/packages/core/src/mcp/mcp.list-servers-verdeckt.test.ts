// Modified for VibeMind (Flissel/rowboat vibemind): listServers shows entries
// only with their secret values hidden; connections still use the real ones.
// Transports and the MCP client are recording fakes, nothing is connected.
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
    file: {} as Record<string, unknown>,
    spaces: {} as Record<string, unknown>,
    configWirft: false,
    connectFehler: null as string | null,
    transports: [] as Array<{ target: string; headers?: Record<string, string> }>,
}));

vi.mock("../di/container.js", () => ({
    default: {
        resolve: (name: string) => {
            if (name !== "mcpConfigRepo") throw new Error(`unexpected resolve ${name}`);
            return {
                getConfig: async () => {
                    if (state.configWirft) throw new Error('Unexpected token in JSON: "probe-wert-dateistueck"');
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
            if (state.connectFehler) throw new Error(state.connectFehler);
        }
        async close() {}
        async listTools() {
            return { tools: [] };
        }
    },
}));

const { cleanup, fehlertextOhneGeheimes, listServers, listTools } = await import("./mcp.js");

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

beforeEach(async () => {
    await cleanup();
    state.configWirft = false;
    state.connectFehler = null;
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
        state.connectFehler = "401 for Bearer probe-wert-datei-bearer at https://h.example/probe-wert-pfad/mcp?k=probe-wert-abfrage";
        await expect(listTools("datei")).rejects.toThrow();
        const liste = await listServers();
        expect(liste.mcpServers.datei.state).toBe("error");
        const fehler = liste.mcpServers.datei.error ?? "";
        expect(fehler).toContain("401 for");
        for (const wert of PROBEWERTE) {
            expect(fehler, wert).not.toContain(wert);
        }
    });

    it("a stored error is hidden even if the entry changed after it was stored", async () => {
        state.connectFehler = "401 for Bearer probe-wert-datei-bearer";
        await expect(listTools("datei")).rejects.toThrow();
        state.file = { datei: { url: "https://h.example/mcp", headers: { Authorization: "Bearer probe-wert-neu-gedreht" } } };
        const liste = await listServers();
        expect(liste.mcpServers.datei.error ?? "").not.toContain("probe-wert-datei-bearer");
    });
});

describe("fehlertextOhneGeheimes", () => {
    it("removes the secret values of the named entry", async () => {
        const text = await fehlertextOhneGeheimes("datei", "boom Bearer probe-wert-datei-bearer probe-wert-abfrage");
        expect(text).not.toContain("probe-wert-datei-bearer");
        expect(text).not.toContain("probe-wert-abfrage");
        expect(text).toContain("boom");
        expect(await fehlertextOhneGeheimes("space-org", "x probe-wert-spaces-sitzung")).not.toContain("probe-wert-spaces-sitzung");
        expect(await fehlertextOhneGeheimes("lokal", "x probe-wert-umgebung")).not.toContain("probe-wert-umgebung");
    });

    it("unknown names and prototype names leave the text unchanged", async () => {
        for (const name of ["fehlt", "", "constructor", "__proto__", "toString"]) {
            await expect(fehlertextOhneGeheimes(name, "x probe-wert-datei-bearer"), name).resolves.toBe("x probe-wert-datei-bearer");
        }
    });

    it("an unreadable configuration gives a fixed text and never throws", async () => {
        state.configWirft = true;
        await expect(fehlertextOhneGeheimes("datei", "Unexpected token probe-wert-dateistueck")).resolves.toBe(
            "The MCP configuration could not be read.",
        );
        await expect(fehlertextOhneGeheimes("", "irgendwas")).resolves.toBe("The MCP configuration could not be read.");
    });
});
