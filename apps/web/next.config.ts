import type { NextConfig } from "next";
const apiOrigin = process.env.API_INTERNAL_URL;
if (!apiOrigin || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(apiOrigin))
  throw new Error("API_INTERNAL_URL must be a configured loopback API origin");
const config: NextConfig = {
  transpilePackages: ["@nutdeli/contracts"],
  async rewrites() {
    return [{ source: "/api/:path*", destination: apiOrigin + "/api/:path*" }];
  },
};
export default config;
