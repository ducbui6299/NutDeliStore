import type { NextConfig } from "next";
import path from "node:path";
const apiOrigin = process.env.API_INTERNAL_URL;
if (!apiOrigin || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(apiOrigin))
  throw new Error("API_INTERNAL_URL must be a configured loopback API origin");
const config: NextConfig = {
  turbopack: { root: path.resolve(__dirname, "../..") },
  transpilePackages: ["@nutdeli/contracts"],
  async headers() {
    return ["/checkout", "/orders/:path*"].map((source) => ({
      source,
      headers: [
        { key: "Cache-Control", value: "private, no-store" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
      ],
    }));
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: apiOrigin + "/api/:path*" }];
  },
};
export default config;
