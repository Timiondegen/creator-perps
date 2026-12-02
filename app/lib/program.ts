/**
 * Public devnet deployment. The fallbacks are the live addresses, so a Vercel
 * project with zero environment variables still points at this program.
 * Override with the matching NEXT_PUBLIC_* variable for a different deploy.
 */
export const PROGRAM_ID =
  process.env.NEXT_PUBLIC_PROGRAM_ID || "2UVYQjrtk8fbDUwu8JPMDcahRZ7vnUmTJNw9S5pgsrKJ";

export const CONFIG_ADDRESS =
  process.env.NEXT_PUBLIC_CONFIG_ADDRESS || "FPcKRPyHCwGqaPh4PFC6Cp8eDDcJPXBhkohKwCX2fiGp";

export const USDC_MINT =
  process.env.NEXT_PUBLIC_USDC_MINT || "FUrnh3Pj5XZXZSjJrgnQEUAnBsZB2RT4CFqduvdjTJiz";

export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com";
