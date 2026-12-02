import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  transpilePackages: ["@creator-perps/core"],
  // The app lives in app/ and imports packages/core plus data/ one level up.
  outputFileTracingRoot: path.resolve(__dirname, ".."),
  serverExternalPackages: ["@coral-xyz/anchor", "@solana/web3.js", "@solana/spl-token"],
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
