// Modified for VibeMind (Flissel/rowboat vibemind): new module — the built-in
// shell (executeCommand) is offered and executed only in runs with a human or
// in children of a desktop chat.
//
// A shell command cannot be checked reliably by its text (globs, variables,
// env / printenv): the allow-list fast path and the protected-path check only
// see the wording. A run no human watches takes its input from notes, mail
// and web pages and runs with automatic permission, so it does not get the
// shell at all; it searches with the file builtins (file-grep, file-glob,
// file-readText, file-list), which the headless sandbox confines.
//
// One rule, used by createTurn (not offered), by skill additions mid-turn
// (not added), by the runtime before any permission check (a stored tool set
// that still holds it: refused) and by the tool execution
// (ToolContext.shellLocked, refused in execTool). The legacy engine is locked
// through its headlessSandbox (execTool refuses executeCommand there too).

const SHELL_TOOL_ID = "builtin:executeCommand";

// The error both the runtime and execTool return for a refused shell call.
export const SHELL_LOCKED_MESSAGE =
    "Shell commands are not available in runs without a human. Use the file tools instead: file-grep to search file contents, file-glob to find files by name, file-readText to read a file, file-list to list a folder.";

export interface ShellLockInput {
    // The turn comes from a mobile channel (config.channel set).
    channel: boolean;
    sessionId: string | null;
    humanAvailable: boolean;
    // config.sandbox?.exempt === true (spawn-agent sets it for children of a
    // desktop chat).
    sandboxExempt: boolean;
}

// True when the run must not get executeCommand: a channel run, or a run
// without a human that is not the child of a desktop chat. A child of a
// desktop chat is the same as runtime.ts's desktopChild: no channel, no
// session, sandbox exempt.
export function shellLockedTurn(input: ShellLockInput): boolean {
    if (input.channel) {
        return true;
    }
    const desktopChild = input.sessionId === null && input.sandboxExempt;
    return !input.humanAvailable && !desktopChild;
}

// False only for the built-in executeCommand, recognised by its toolId like
// human-present-tools.ts does — an MCP tool that happens to share the name is
// not the built-in one and stays.
export function offeredInShellLockedTurn(tool: { toolId: string; name: string }): boolean {
    return tool.toolId !== SHELL_TOOL_ID;
}
