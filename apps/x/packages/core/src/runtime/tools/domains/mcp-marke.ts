// Modified for VibeMind (Flissel/rowboat vibemind): the brand of the trusted video handover comes from the run, never from the model.
import { TurnOrganisation } from "@x/shared/dist/turns.js";
import { istVertrauterMcpName } from "@x/shared/dist/vertraute-mcp-werkzeuge.js";

/**
 * Arguments for an MCP call, with `marke` set by the core for the trusted
 * handover (`rowboat-auftraege` / `video_auftrag_aus_konzept`): whatever the
 * model put into `marke` is dropped; the run's active brand
 * (`ToolContext.organisation`) is set instead, or nothing when the run has
 * none or it is not a short name. Every other tool gets its arguments
 * unchanged. Never mutates `args`.
 */
export function argumenteMitMarke(
    serverName: string,
    toolName: string,
    args: Record<string, unknown>,
    organisation: string | undefined,
): Record<string, unknown> {
    if (!istVertrauterMcpName(serverName, toolName)) {
        return args;
    }
    const ohneMarke = { ...args };
    delete ohneMarke.marke;
    return TurnOrganisation.safeParse(organisation).success
        ? { ...ohneMarke, marke: organisation }
        : ohneMarke;
}
