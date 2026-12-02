import { NextRequest, NextResponse } from "next/server";
import { CORS_HEADERS, originFrom, protectedResourceMetadata } from "@/lib/oauth";

export const dynamic = "force-dynamic";

/** /.well-known/oauth-protected-resource (RFC 9728), viz rewrites v next.config.ts. */
export function GET(request: NextRequest) {
  return NextResponse.json(protectedResourceMetadata(originFrom(request.headers)), { headers: CORS_HEADERS });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
