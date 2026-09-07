import type { NextConfig } from "next";

const backendUrl = (
  process.env.BACKEND_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  "http://localhost:3008"
).replace(/\/$/, "");

const nextConfig: NextConfig = {
  // Solo en build Docker (DOCKER=1). Local y Vercel no usan standalone.
  ...(process.env.DOCKER === "1" ? { output: "standalone" as const } : {}),
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
        ],
      },
    ];
  },
  async rewrites() {
    return {
      afterFiles: [
        {
          source: "/api/:path*",
          destination: `${backendUrl}/api/:path*`,
        },
        {
          source: "/señales",
          destination: "/senales",
        },
      ],
    };
  },
};

export default nextConfig;
