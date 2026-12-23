/* A door for the agents of this computer: the Model Context Protocol over HTTP
   at /mcp, and the page that plays at /. It listens on 127.0.0.1 and nothing
   else. A web page cannot knock: the Host must be ours and an Origin is refused. */
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { extname, resolve, sep } from "node:path";
import { release } from "../src/project";
import { longestWait } from "./deck";
import { instructions, tools } from "./tools";

const versions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const limit = 1024 * 1024;
const types: Record<string, string> = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};
const policy =
  "default-src 'self'; script-src 'self' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function body(req: IncomingMessage) {
  return new Promise<string>((done, failed) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        failed(Error("too large"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => done(Buffer.concat(chunks).toString("utf8")));
    req.on("error", failed);
  });
}
const json = (res: ServerResponse, status: number, value?: unknown) => {
  res.writeHead(status, {
    "Cache-Control": "no-store",
    ...(value !== undefined && { "Content-Type": "application/json" }),
  });
  res.end(value === undefined ? undefined : JSON.stringify(value));
};

export async function openDoor(dir: string, port: number, tries = 10) {
  const base = resolve(dir);
  let at = port;
  const home = () => `http://127.0.0.1:${at}/`;
  let page: { id: string; res: ServerResponse } | undefined;
  type Reply = { result?: unknown; error?: string };
  const calls = new Map<string, (r: Reply) => void>();

  function send(res: ServerResponse, event: string, data: unknown) {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }
  function ask(name: string, args: unknown): Promise<Reply> {
    if (!page)
      return Promise.resolve({
        error: `The garden is not open. Ask the person to open Modular Garden (${home()}).`,
      });
    const id = randomUUID();
    const { res } = page;
    return new Promise((done) => {
      const end = (r: Reply) => {
        clearTimeout(timer);
        calls.delete(id);
        done(r);
      };
      const timer = setTimeout(
        () => end({ error: "The garden did not answer. Try again." }),
        (longestWait + 15) * 1000,
      );
      calls.set(id, end);
      send(res, "call", { id, name, args });
    });
  }
  function hangUp(why: string) {
    for (const end of [...calls.values()]) end({ error: why });
  }
  function events(req: IncomingMessage, res: ServerResponse, take: boolean) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
    });
    if (page && !take) {
      send(res, "replaced", {});
      res.end();
      return;
    }
    if (page) {
      send(page.res, "replaced", {});
      page.res.end();
      hangUp("The garden moved to another window. Call get_garden.");
    }
    const mine = (page = { id: randomUUID(), res });
    send(res, "hello", { page: mine.id, url: home() + "mcp" });
    const beat = setInterval(() => res.write(": \n\n"), 15000);
    req.on("close", () => {
      clearInterval(beat);
      if (page !== mine) return;
      page = undefined;
      hangUp("The garden was closed.");
    });
  }

  async function rpc(message: unknown) {
    const { id, method, params } = (message ?? {}) as {
      id?: unknown;
      method?: unknown;
      params?: Record<string, unknown>;
    };
    if (typeof method !== "string" || Array.isArray(message))
      return {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Invalid request" },
      };
    if (id === undefined) return undefined;
    const ok = (result: unknown) => ({ jsonrpc: "2.0", id, result });
    const bad = (code: number, message: string) => ({
      jsonrpc: "2.0",
      id,
      error: { code, message },
    });
    if (method === "initialize")
      return ok({
        protocolVersion: versions.includes(params?.protocolVersion as string)
          ? params!.protocolVersion
          : versions[0],
        capabilities: { tools: {} },
        serverInfo: { name: "modular-garden", version: release },
        instructions,
      });
    if (method === "ping") return ok({});
    if (method === "tools/list") return ok({ tools });
    if (method === "tools/call") {
      const name = params?.name;
      if (!tools.some((t) => t.name === name))
        return bad(-32602, "Unknown tool");
      const r = await ask(name as string, params?.arguments ?? {});
      return ok({
        content: [{ type: "text", text: r.error ?? JSON.stringify(r.result) }],
        ...(r.error !== undefined && { isError: true }),
      });
    }
    return bad(-32601, "Unknown method");
  }

  const server = createServer(async (req, res) => {
    try {
      const host = (req.headers.host ?? "").toLowerCase();
      if (host !== `127.0.0.1:${at}` && host !== `localhost:${at}`)
        return json(res, 403);
      const { pathname, searchParams } = new URL(req.url!, home());
      const { origin } = req.headers;
      if (pathname === "/mcp") {
        if (origin) return json(res, 403);
        if (req.method === "DELETE") return json(res, 200);
        if (req.method !== "POST") {
          res.setHeader("Allow", "POST");
          return json(res, 405);
        }
        if (!/^application\/json\b/i.test(req.headers["content-type"] ?? ""))
          return json(res, 415);
        let message: unknown;
        try {
          message = JSON.parse(await body(req));
        } catch {
          return json(res, 400, {
            jsonrpc: "2.0",
            id: null,
            error: { code: -32700, message: "Not JSON" },
          });
        }
        const answer = await rpc(message);
        return answer ? json(res, 200, answer) : json(res, 202);
      }
      // The rest is only for our own page.
      if (origin && origin !== `http://${host}`) return json(res, 403);
      const site = req.headers["sec-fetch-site"];
      if (pathname.startsWith("/stage/")) {
        if (site && site !== "same-origin") return json(res, 403);
        if (pathname === "/stage/events" && req.method === "GET")
          return events(req, res, searchParams.has("take"));
        if (pathname === "/stage/reply" && req.method === "POST") {
          const reply = JSON.parse(await body(req));
          if (reply.page !== page?.id) return json(res, 409);
          calls.get(reply.id)?.(reply);
          return json(res, 204);
        }
        return json(res, 404);
      }
      if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405);
      const file = resolve(
        base,
        "." + (pathname === "/" ? "/index.html" : decodeURIComponent(pathname)),
      );
      if (!file.startsWith(base + sep)) return json(res, 404);
      const data = await readFile(file).catch(() => undefined);
      if (!data) return json(res, 404);
      res.writeHead(200, {
        "Content-Type": types[extname(file)] ?? "application/octet-stream",
        "Content-Security-Policy": policy,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      });
      res.end(data);
    } catch {
      if (!res.headersSent) json(res, 400);
      else res.end();
    }
  });
  await new Promise<void>((done, failed) => {
    const attempt = (left: number) => {
      server.once("error", (e: NodeJS.ErrnoException) => {
        if (e.code !== "EADDRINUSE" || !left) return failed(e);
        at++;
        attempt(left - 1);
      });
      server.listen(at, "127.0.0.1", () => {
        at = (server.address() as AddressInfo).port;
        server.removeAllListeners("error");
        done();
      });
    };
    attempt(tries);
  });
  return {
    url: home() + "mcp",
    page: home(),
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}
