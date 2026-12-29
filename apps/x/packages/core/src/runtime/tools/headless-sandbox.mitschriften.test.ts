// Modified for VibeMind (Flissel/rowboat vibemind): new test. Runs with
// sandbox.hideMitschriften neither read nor change a folder Mitschriften;
// every other run keeps its access. Real execTool on a throwaway workspace.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// WorkDir is read from the env at module load — set it before importing.
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sandbox-ms-")));
process.env.ROWBOAT_WORKDIR = root;

const { execTool } = await import("./exec-tool.js");
const { createSandboxChecker, EMPTY_SANDBOX, legacySandbox } = await import("./headless-sandbox.js");
type ToolContext = import("./exec-tool.js").ToolContext;
type HeadlessSandbox = import("./headless-sandbox.js").HeadlessSandbox;

const HIDDEN = [
    "knowledge/Mitschriften/Kurse/geheim-a.md",
    "knowledge/Mitschriften/Anmerkungen/geheim-b.md",
    "knowledge/_konflikte/Mitschriften/Kurse/geheim-c.md",
    "knowledge/Archiv/mitSCHRIFTEN/geheim-d.md",
];
const OPEN = ["knowledge/People/p.md", "knowledge/Themen/Mitschriften.md"];
const TEXT = "Musterfirma\n";

const HIDE: HeadlessSandbox = { ...EMPTY_SANDBOX, hideMitschriften: true };

function ctx(headlessSandbox?: HeadlessSandbox, extra: Partial<ToolContext> = {}): ToolContext {
    return {
        runId: "t1",
        toolCallId: "c1",
        signal: new AbortController().signal,
        abortRegistry: {} as ToolContext["abortRegistry"],
        publish: async () => undefined,
        ...(headlessSandbox ? { headlessSandbox, autorunContentForbidden: true } : {}),
        ...extra,
    };
}
const call = async (name: string, input: Record<string, unknown>, c: ToolContext) =>
    (await execTool({ type: "builtin", name }, input, c)) as { error?: string } & Record<string, unknown>;

function snapshot(): Record<string, string> {
    const files = fs.readdirSync(path.join(root, "knowledge"), { recursive: true }) as string[];
    return Object.fromEntries(
        files
            .map((rel) => path.join(root, "knowledge", rel))
            .filter((abs) => fs.statSync(abs).isFile())
            .map((abs) => [path.relative(root, abs).split(path.sep).join("/"), fs.readFileSync(abs, "utf8")]),
    );
}

beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    fs.rmSync(path.join(root, "knowledge"), { recursive: true, force: true });
    for (const rel of [...HIDDEN, ...OPEN]) {
        fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
        fs.writeFileSync(path.join(root, rel), TEXT);
    }
});
afterAll(() => {
    fs.rmSync(root, { recursive: true, force: true });
});

describe("file-grep / file-glob / file-list drop everything in Mitschriften", () => {
    const grep = async (c: ToolContext, fileGlob?: string) =>
        ((await call("file-grep", { pattern: "Musterfirma", searchPath: "knowledge", ...(fileGlob ? { fileGlob } : {}) }, c))
            .matches as Array<{ file: string }>).map((m) => `knowledge/${m.file.split(path.sep).join("/")}`).sort();
    const glob = async (c: ToolContext, pattern = "**/*.md") =>
        ((await call("file-glob", { pattern, cwd: "knowledge" }, c)).files as string[])
            .map((f) => `knowledge/${f.split(path.sep).join("/")}`).sort();
    const all = [...HIDDEN, ...OPEN].sort();

    it("with the field", async () => {
        expect(await grep(ctx(HIDE))).toEqual([...OPEN].sort());
        expect(await grep(ctx(HIDE), "**/*.md")).toEqual([...OPEN].sort());
        expect(await glob(ctx(HIDE))).toEqual([...OPEN].sort());
        expect(await glob(ctx(HIDE), "Mitschriften/**/*")).toEqual([]);
        const listed = JSON.stringify(await call("file-list", { path: "knowledge", recursive: true }, ctx(HIDE)));
        expect(listed).toContain("p.md");
        expect(listed).not.toMatch(/geheim|Kurse|Anmerkungen/);
    });

    it.each<[string, ToolContext]>([
        ["headless run without the field (own background task, live note)", ctx(EMPTY_SANDBOX)],
        ["channel run", ctx(EMPTY_SANDBOX, { channel: { readOnlyMcpTools: [] } })],
        ["desktop chat", ctx()],
    ])("unchanged: %s", async (_name, c) => {
        expect(await grep(c)).toEqual(all);
        expect(await glob(c)).toEqual(all);
        expect(await call("file-readText", { path: HIDDEN[0] }, c)).not.toHaveProperty("error");
    });
});

describe("direct access to Mitschriften is refused with the field", () => {
    const cases = (p: string): Array<[string, Record<string, unknown>]> => [
        ["file-readText", { path: p }],
        ["file-exists", { path: p }],
        ["file-stat", { path: p }],
        ["file-list", { path: path.posix.dirname(p) }],
        ["file-glob", { pattern: "*", cwd: path.posix.dirname(p) }],
        ["file-grep", { pattern: "x", searchPath: p }],
        ["parseFile", { path: p }],
        ["LLMParse", { path: p, prompt: "x" }],
        ["file-copy", { from: p, to: "knowledge/People/kopie.md" }],
        ["file-copy", { from: "knowledge/People/p.md", to: `${p}.neu.md` }],
        ["file-writeText", { path: p, data: "x" }],
        ["file-writeText", { path: `${p}.neu.md`, data: "x" }],
        ["file-editText", { path: p, oldString: "Musterfirma", newString: "x" }],
        ["file-mkdir", { path: `${path.posix.dirname(p)}/neu` }],
        ["file-remove", { path: p }],
        ["file-rename", { from: p, to: "knowledge/People/weg.md" }],
        ["file-rename", { from: "knowledge/People/p.md", to: `${p}.neu.md` }],
    ];

    it.each(HIDDEN)("every read and write op: %s", async (p) => {
        const before = snapshot();
        for (const [tool, input] of cases(p)) {
            const { error } = await call(tool, input, ctx(HIDE));
            expect(error, `${tool} ${JSON.stringify(input)}`).toMatch(/closed to this background run/);
        }
        expect(snapshot()).toEqual(before);
    });

    it("the message names nothing but the path the agent passed", async () => {
        const { error } = await call("file-list", { path: "knowledge/Mitschriften" }, ctx(HIDE));
        expect(error).toContain('"knowledge/Mitschriften"');
        expect(error).not.toMatch(/Kurse|Anmerkungen|geheim/);
    });

    it("a parent folder that holds Mitschriften can neither be moved nor removed", async () => {
        const before = snapshot();
        for (const [tool, input] of [
            ["file-remove", { path: "knowledge/_konflikte" }],
            ["file-rename", { from: "knowledge/_konflikte", to: "knowledge/weg" }],
        ] as const) {
            const { error } = await call(tool, input, ctx(HIDE));
            expect(error, tool).toMatch(/closed to this background run/);
            expect(error, tool).not.toMatch(/Mitschriften|geheim/);
        }
        expect(snapshot()).toEqual(before);
    });

    it("other spellings of the path reach the same rule", async () => {
        for (const p of [
            "knowledge/MITSCHRIFTEN/Kurse/geheim-a.md",
            "knowledge/People/../Mitschriften/Kurse/geheim-a.md",
            path.join(root, HIDDEN[0]),
        ]) {
            expect((await call("file-readText", { path: p }, ctx(HIDE))).error, p).toMatch(/closed to this background run/);
        }
    });

    it("a link into the folder and a folder that is itself a link are closed too", async () => {
        const outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sandbox-ms-out-")));
        try {
            fs.writeFileSync(path.join(outside, "geheim-e.md"), TEXT);
            fs.symlinkSync(path.join(root, "knowledge/Mitschriften/Kurse"), path.join(root, "knowledge/Tarnung"), "junction");
            fs.mkdirSync(path.join(root, "knowledge/Extern"));
            fs.symlinkSync(outside, path.join(root, "knowledge/Extern/Mitschriften"), "junction");
            for (const p of ["knowledge/Tarnung/geheim-a.md", "knowledge/Extern/Mitschriften/geheim-e.md"]) {
                expect((await call("file-readText", { path: p }, ctx(HIDE))).error, p).toMatch(/closed to this background run/);
            }
        } finally {
            fs.rmSync(path.join(root, "knowledge"), { recursive: true, force: true });
            fs.rmSync(outside, { recursive: true, force: true });
        }
    });

    it("ownFiles / ownDirs do not open the folder again; other notes stay writable", async () => {
        const own: HeadlessSandbox = { ...HIDE, ownFiles: [HIDDEN[0]], ownDirs: ["knowledge/Mitschriften/"] };
        expect((await call("file-readText", { path: HIDDEN[0] }, ctx(own))).error).toMatch(/closed to this background run/);
        expect(await call("file-writeText", { path: "knowledge/People/neu.md", data: "x" }, ctx(HIDE))).not.toHaveProperty("error");
        expect(await call("file-readText", { path: OPEN[1] }, ctx(HIDE))).not.toHaveProperty("error");
    });

    it("Agent Notes keeps its own folder and still does not get at Mitschriften", async () => {
        const c = ctx({ ...HIDE, ownDirs: ["knowledge/Agent Notes/"] });
        const file = "knowledge/Agent Notes/style/email.md";
        expect(await call("file-mkdir", { path: path.posix.dirname(file) }, c)).not.toHaveProperty("error");
        expect(await call("file-writeText", { path: file, data: "alt" }, c)).not.toHaveProperty("error");
        expect(await call("file-editText", { path: file, oldString: "alt", newString: "neu" }, c)).not.toHaveProperty("error");
        expect(JSON.stringify(await call("file-readText", { path: file }, c))).toContain("neu");
        expect(JSON.stringify(await call("file-list", { path: "knowledge/Agent Notes", recursive: true }, c))).toContain("email.md");
        for (const p of HIDDEN) {
            expect((await call("file-readText", { path: p }, c)).error, p).toMatch(/closed to this background run/);
        }
        expect(JSON.stringify(await call("file-list", { path: "knowledge", recursive: true }, c))).not.toMatch(/geheim/);
    });

    it("judges against the injected workspace root, not WorkDir", async () => {
        const fake = path.join(root, "anderswo");
        const c = createSandboxChecker({ workspaceRoot: async () => fake, resolvePath: async (p) => path.resolve(fake, p) });
        await expect(c.toolError("file-readText", { path: HIDDEN[0] }, HIDE)).resolves.toMatch(/closed to this background run/);
        await expect(c.toolError("file-readText", { path: HIDDEN[0] }, EMPTY_SANDBOX)).resolves.toBeNull();
        expect(await c.readFilter(HIDE)(path.join(fake, HIDDEN[2]))).toBe(false);
        expect(await c.readFilter(HIDE)(path.join(fake, OPEN[0]))).toBe(true);
    });
});

describe("legacy engine scope", () => {
    it("closes the folder for the four agents nobody asks for, for no other", () => {
        for (const name of ["note_creation", "note_curation", "note_tagging_agent", "agent_notes_agent"]) {
            expect(legacySandbox(name), name).toEqual(HIDE);
        }
        for (const name of ["copilot", "background-task-agent", "live-note-agent", "inline_task_agent", null]) {
            expect(legacySandbox(name), String(name)).toEqual(EMPTY_SANDBOX);
        }
    });
});
