import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Adresy, na kterých Claude (MCP konektor) hledá informace o přihlášení.
  async rewrites() {
    return [
      { source: "/.well-known/oauth-authorization-server/:path*", destination: "/api/oauth/metadata" },
      { source: "/.well-known/oauth-protected-resource/:path*", destination: "/api/oauth/protected-resource" },
    ];
  },
  // Stránku s povolením přístupu nesmí jiný web vložit do rámu (ochrana proti podstrčenému kliknutí).
  async headers() {
    return [
      {
        source: "/oauth/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      },
    ];
  },
};

export default nextConfig;
