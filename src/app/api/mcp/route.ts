import { NextRequest, NextResponse } from "next/server";
import { CORS_HEADERS, OAUTH_SCOPE, originFrom, resourceMetadataUrl, verifyAccessToken } from "@/lib/oauth";
import { getStore } from "@/lib/store";
import { SERVER_INSTRUCTIONS, TOOLS, ToolError } from "@/lib/mcp/tools";

export const dynamic = "force-dynamic";

/**
 * MCP server (Streamable HTTP, bezstavový): Claude posílá JSON-RPC zprávy
 * metodou POST a dostává obyčejné JSON odpovědi. Přístup jen s tokenem
 * z OAuth přihlášení (/oauth/authorize).
 */

const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const SERVER_INFO = { name: "web-manager", title: "Web Manager", version: "1.0.0" };

type JsonRpcId = string | number | null;
interface JsonRpcMessage {
  jsonrpc?: unknown;
  id?: JsonRpcId;
  method?: unknown;
  params?: Record<string, unknown>;
}

const result = (id: JsonRpcId, value: unknown) => ({ jsonrpc: "2.0", id, result: value });
const failure = (id: JsonRpcId, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });

function unauthorized(request: NextRequest) {
  const origin = originFrom(request.headers);
  const hadToken = request.headers.has("authorization");
  return NextResponse.json(failure(null, -32001, "Nepřihlášeno - připoj konektor znovu."), {
    status: 401,
    headers: {
      ...CORS_HEADERS,
      "WWW-Authenticate": `Bearer resource_metadata="${resourceMetadataUrl(origin)}", scope="${OAUTH_SCOPE}"${
        hadToken ? ', error="invalid_token"' : ""
      }`,
    },
  });
}

async function callTool(params: Record<string, unknown> | undefined) {
  const tool = TOOLS.find((t) => t.name === params?.name);
  if (!tool) return null;

  const args = params?.arguments && typeof params.arguments === "object" ? (params.arguments as Record<string, unknown>) : {};
  const text = (value: string, isError = false) => ({ content: [{ type: "text", text: value }], isError });

  const store = getStore();
  if (!store) return text("Úložiště není nastavené (chybí DATABASE_URL).", true);

  try {
    const output = await tool.run(args, { store });
    return text(JSON.stringify(output));
  } catch (error) {
    if (error instanceof ToolError) return text(error.message, true);
    console.error(`MCP nástroj ${tool.name} selhal`, error);
    return text("Na serveru se něco pokazilo, zkus to prosím znovu.", true);
  }
}

async function handle(message: JsonRpcMessage): Promise<object | null> {
  if (!message || typeof message !== "object" || message.jsonrpc !== "2.0") {
    return failure(null, -32600, "Neplatná JSON-RPC zpráva.");
  }
  // Odpovědi klienta a notifikace (bez id) se nepotvrzují.
  if (typeof message.method !== "string" || message.id === undefined || message.id === null) return null;
  const { id, method, params } = message;

  switch (method) {
    case "initialize": {
      const requested = typeof params?.protocolVersion === "string" ? params.protocolVersion : "";
      return result(id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(requested) ? requested : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: SERVER_INSTRUCTIONS,
      });
    }
    case "ping":
      return result(id, {});
    case "tools/list":
      return result(id, {
        tools: TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({
          name,
          title,
          description,
          inputSchema,
          annotations: { title, ...annotations },
        })),
      });
    case "tools/call": {
      const output = await callTool(params);
      return output ? result(id, output) : failure(id, -32602, `Neznámý nástroj: ${String(params?.name)}`);
    }
    case "resources/list":
      return result(id, { resources: [] });
    case "resources/templates/list":
      return result(id, { resourceTemplates: [] });
    case "prompts/list":
      return result(id, { prompts: [] });
    case "logging/setLevel":
      return result(id, {});
    default:
      return failure(id, -32601, `Metoda není podporovaná: ${method}`);
  }
}

export async function POST(request: NextRequest) {
  if (!verifyAccessToken(request.headers.get("authorization"))) return unauthorized(request);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(failure(null, -32700, "Neplatný JSON."), { status: 400, headers: CORS_HEADERS });
  }

  const batch = Array.isArray(body);
  const messages = (batch ? body : [body]) as JsonRpcMessage[];
  const responses: object[] = [];
  for (const message of messages) {
    const response = await handle(message);
    if (response) responses.push(response);
  }

  if (responses.length === 0) return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
  return NextResponse.json(batch ? responses : responses[0], { headers: CORS_HEADERS });
}

/** Server neposílá události sám od sebe, takže žádný SSE stream. */
export function GET(request: NextRequest) {
  if (!verifyAccessToken(request.headers.get("authorization"))) return unauthorized(request);
  return new NextResponse(null, { status: 405, headers: { ...CORS_HEADERS, Allow: "POST" } });
}

export function DELETE(request: NextRequest) {
  if (!verifyAccessToken(request.headers.get("authorization"))) return unauthorized(request);
  return new NextResponse(null, { status: 405, headers: { ...CORS_HEADERS, Allow: "POST" } });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
