import * as anchor from "@coral-xyz/anchor";
import { CREATORS, quoteCreator, refreshCreator, scaleIndex, type Creator } from "@creator-perps/core";
import { Connection, Keypair } from "@solana/web3.js";
import BN from "bn.js";
import { readFileSync } from "node:fs";

const IDL_PATHS = ["app/public/idl/creator_perps.json", "target/idl/creator_perps.json"];

/**
 * Push the mindshare print on chain every run.
 *
 *   KEEPER_KEYPAIR='[...json array...]' npm run keeper
 *   ANCHOR_WALLET=keys/deployer.json npm run keeper
 *
 * Optional X_BEARER_TOKEN refreshes each creator from the X API first.
 * With no token, the bundled snapshot is what gets pushed.
 * The key is an environment variable or a gitignored file. Never commit it.
 */
function loadIdl(): anchor.Idl {
  for (const path of IDL_PATHS) {
    try {
      return JSON.parse(readFileSync(path, "utf8")) as anchor.Idl;
    } catch {
      // Try the next checked-in or locally built IDL.
    }
  }
  throw new Error(`No program IDL. Expected one of: ${IDL_PATHS.join(", ")}`);
}

function loadKeypair(): Keypair {
  const raw = process.env.KEEPER_KEYPAIR?.trim();
  if (raw) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("KEEPER_KEYPAIR must be the keypair JSON array, with no extra quotes.");
    }
    if (!Array.isArray(parsed) || parsed.some((byte) => typeof byte !== "number")) {
      throw new Error("KEEPER_KEYPAIR must be a JSON array of numbers, the same bytes as a Solana CLI keypair file.");
    }
    return Keypair.fromSecretKey(Uint8Array.from(parsed as number[]));
  }

  const file = process.env.ANCHOR_WALLET?.trim();
  if (file) {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as number[];
    return Keypair.fromSecretKey(Uint8Array.from(parsed));
  }

  throw new Error(
    "Set KEEPER_KEYPAIR to the keypair JSON array, or ANCHOR_WALLET to a gitignored keypair file. Do not commit the key.",
  );
}

async function creatorsToPush(): Promise<Creator[]> {
  const token = process.env.X_BEARER_TOKEN?.trim();
  if (!token) {
    console.log("No X_BEARER_TOKEN. Pushing the bundled snapshot.");
    return CREATORS;
  }

  console.log("X_BEARER_TOKEN is set. Refreshing mindshare, then pushing.");
  const next: Creator[] = [];
  for (const creator of CREATORS) {
    try {
      const refreshed = await refreshCreator(creator, token);
      refreshed.ticker = creator.ticker;
      refreshed.bias = creator.bias;
      next.push(refreshed);
      console.log(`refreshed @${creator.handle}  followers=${refreshed.followers}  quality=${refreshed.dataQuality}`);
    } catch (err) {
      console.error(`kept @${creator.handle}: ${(err as Error).message.split("\n")[0]}`);
      next.push(creator);
    }
  }
  return next;
}

async function main() {
  const keypair = loadKeypair();
  const url = process.env.ANCHOR_PROVIDER_URL || process.env.RPC_URL || "https://api.devnet.solana.com";
  const connection = new Connection(url, "confirmed");
  const wallet = new anchor.Wallet(keypair);
  const provider = new anchor.AnchorProvider(connection, wallet, { commitment: "confirmed" });
  anchor.setProvider(provider);

  const program = new anchor.Program(loadIdl(), provider);
  const [config] = anchor.web3.PublicKey.findProgramAddressSync([Buffer.from("config")], program.programId);
  console.log(`oracle ${keypair.publicKey.toBase58()}`);
  console.log(`program ${program.programId.toBase58()}`);
  console.log(`config ${config.toBase58()}`);

  let pushed = 0;
  for (const creator of await creatorsToPush()) {
    const quote = quoteCreator(creator);
    const price = new BN(scaleIndex(quote.index).toString());
    const [market] = anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("market"), Buffer.from(creator.handle)],
      program.programId,
    );
    try {
      const sig = await program.methods
        .updatePrice(creator.handle, price, false)
        .accounts({ authority: provider.wallet.publicKey, config, market })
        .rpc();
      pushed += 1;
      console.log(`@${creator.handle}  ${quote.index.toFixed(1)}  ${sig}`);
    } catch (err) {
      console.error(`skip @${creator.handle}: ${explain(err)}`);
    }
  }

  if (pushed === 0) {
    throw new Error("No price updates landed. Check that KEEPER_KEYPAIR is the oracle key and that it has devnet SOL.");
  }
  console.log(`pushed ${pushed}`);
}

function explain(err: unknown): string {
  if (err && typeof err === "object" && "logs" in err && Array.isArray((err as { logs?: unknown }).logs)) {
    const logs = (err as { logs: string[] }).logs;
    const line = logs.find((entry) => /Error|failed|unauthorized/i.test(entry));
    if (line) return line.slice(0, 400);
  }
  const message = err instanceof Error ? err.message : String(err);
  return message.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 3).join(" | ").slice(0, 400);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
