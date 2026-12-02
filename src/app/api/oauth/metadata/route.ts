import { NextRequest, NextResponse } from "next/server";
import { CORS_HEADERS, authorizationServerMetadata, originFrom } from "@/lib/oauth";

export const dynamic = "force-dynamic";

/** /.well-known/oauth-authorization-server (RFC 8414), viz rewrites v next.config.ts. */
export function GET(request: NextRequest) {
  return NextResponse.json(authorizationServerMetadata(originFrom(request.headers)), { headers: CORS_HEADERS });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
