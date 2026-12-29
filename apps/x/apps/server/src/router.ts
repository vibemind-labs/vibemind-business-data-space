// Modified for VibeMind (Flissel/rowboat vibemind): RPC accepts only Content-Type application/json (#330, fix round 2).
// The log names no path below a Mitschriften folder.
import { Hono } from 'hono';
import { z } from 'zod';
import { ipc } from '@x/shared';
import { isRpcChannel, type RpcHandlers } from './channels.js';

// POST /rpc/{channel} — body and response are the channel's existing Zod
// req/res schemas from @x/shared ipcSchemas, so the wire contract is the IPC
// contract. The router is generic; only the handler map knows the channels.
export interface RpcRouteOptions {
  // Last check before the handler runs, on the validated arguments: a reason
  // string refuses the call with 403 (so does a throw: fails closed).
  authorizeCall?: (channel: string, args: unknown) => Promise<string | null>;
}

export function createRpcRoutes(handlers: RpcHandlers, opts: RpcRouteOptions = {}): Hono {
  const app = new Hono();

  app.post('/rpc/:channel', async (c) => {
    // VibeMind (#330, fix round 2, review N2): only JSON clients. A browser
    // form (text/plain, urlencoded, multipart) or a cross-origin request
    // without a CORS preflight cannot send application/json, so a page the
    // agent opens can never drive RPC even when it knows a key. Every
    // legitimate client (packages/client rpc.ts, main's rpc-forwarder and
    // server-host, the VibeMind bots) sends application/json.
    if (!isJsonContentType(c.req.header('content-type'))) {
      return c.json(
        { error: { code: 'unsupported_media_type', message: 'POST /rpc/* needs Content-Type: application/json' } },
        415,
      );
    }
    const channel = c.req.param('channel');
    // Unexposed channels 404 like unknown ones — don't enumerate the surface.
    if (!isRpcChannel(channel) || !(channel in handlers)) {
      return c.json({ error: { code: 'unknown_channel', message: `unknown channel: ${channel}` } }, 404);
    }

    let body: unknown = null;
    const raw = await c.req.text();
    if (raw.length > 0) {
      try {
        body = JSON.parse(raw);
      } catch {
        return c.json({ error: { code: 'invalid_request', message: 'body is not valid JSON' } }, 400);
      }
    }

    let args;
    try {
      args = ipc.validateRequest(channel, body);
    } catch (err) {
      const issues = err instanceof z.ZodError ? err.issues : undefined;
      return c.json({ error: { code: 'invalid_request', message: 'request failed validation', issues } }, 400);
    }

    if (opts.authorizeCall) {
      let refusal: string | null;
      try {
        refusal = await opts.authorizeCall(channel, args);
      } catch {
        refusal = 'authorization check failed';
      }
      if (refusal !== null) {
        // The reason stays in the server log; the caller learns only the refusal.
        console.error(`[server] rpc ${channel} refused for a scoped key: ${refusal}`);
        return c.json({ error: { code: 'forbidden', message: 'key not allowed for this path' } }, 403);
      }
    }

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await (handlers[channel] as (a: unknown) => Promise<unknown>)(args as any);
      return c.json(ipc.validateResponse(channel, result) as object);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // Only the message crosses the wire; the cause chain (an errno, a
      // nested socket error) is worth its line here, where it dies otherwise.
      const cause = err instanceof Error && err.cause !== undefined ? ` — cause: ${describeCause(err.cause)}` : '';
      const line = namesMitschriftenPath(message + cause) ? errorCode(err) : message + cause;
      console.error(`[server] rpc ${channel} failed: ${line}`);
      return c.json({ error: { code: 'internal', message } }, 500);
    }
  });

  return app;
}

// The media type alone, parameters (charset) ignored, case-insensitive.
export function isJsonContentType(header: string | undefined): boolean {
  if (!header) return false;
  return header.split(';')[0].trim().toLowerCase() === 'application/json';
}

// VibeMind: a path below a folder named Mitschriften carries the title of a
// recorded meeting, possibly one that was just deleted; the log must not keep
// it. Same folder rule as core's knowledge/mitschriften.ts (any depth, any
// letter case), which takes a path; this is free text around one.
function namesMitschriftenPath(text: string): boolean {
  return /(?:^|[^\p{L}\p{N}_.-])mitschriften[\\/]/iu.test(text);
}

// The error's code, else that of its first cause with one, else its type.
function errorCode(err: unknown): string {
  return findCode(err) ?? (err instanceof Error ? err.name : 'unknown');
}

function findCode(err: unknown, depth = 0): string | undefined {
  if (!(err instanceof Error) || depth > 3) return undefined;
  const code = (err as { code?: unknown }).code;
  if (typeof code === 'string' && /^\w+$/.test(code)) return code;
  if (err instanceof AggregateError) return err.errors.map((e) => findCode(e, depth + 1)).find(Boolean);
  return findCode(err.cause, depth + 1);
}

function describeCause(cause: unknown): string {
  if (cause instanceof AggregateError) return cause.errors.map(describeCause).join('; ');
  if (cause instanceof Error) {
    const code = (cause as { code?: unknown }).code;
    return typeof code === 'string' ? `${code} ${cause.message}`.trim() : cause.message;
  }
  return String(cause);
}
