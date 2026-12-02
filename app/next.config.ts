import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  transpilePackages: ["@creator-perps/core"],
  // Same root as turbopack so packages/core and data/ (one level up) stay
  // visible. Do not externalize @solana/web3.js or Anchor: those requires were
  // traced at the monorepo root, which Vercel does not install when the
  // project root is `app`, and the devnet function exited before the handler.
  outputFileTracingRoot: path.resolve(__dirname, ".."),
  turbopack: {
    root: path.resolve(__dirname, ".."),
    resolveAlias: {
      "@creator-perps/core": path.resolve(__dirname, "../packages/core/src/index.ts"),
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
