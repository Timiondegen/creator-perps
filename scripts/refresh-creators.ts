import { readFileSync, writeFileSync } from "node:fs";
import { refreshCreator, type Creator } from "@creator-perps/core";

/**
 * Pull a fresh X snapshot into packages/core/src/creators.json.
 *
 *   X_BEARER_TOKEN=... npm run refresh-creators
 *   X_BEARER_TOKEN=... npm run refresh-creators -- inno_sol
 *
 * Ticker, bias, and the existing note are kept when a field comes back empty.
 * Mention counts stay null if the recent-counts endpoint rejects the token.
 */
const token = process.env.X_BEARER_TOKEN;
if (!token) {
  console.error("Set X_BEARER_TOKEN. Without it the Dec 2 snapshot is left untouched.");
  process.exit(1);
}

const path = "packages/core/src/creators.json";
const doc = JSON.parse(readFileSync(path, "utf8")) as { capturedAt: string; creators: Creator[] };
const only = process.argv[2]?.replace(/^@/, "").toLowerCase();
const next: Creator[] = [];

for (const creator of doc.creators) {
  if (only && creator.handle !== only) {
    next.push(creator);
    continue;
  }
  try {
    const refreshed = await refreshCreator(creator, token);
    refreshed.ticker = creator.ticker;
    refreshed.bias = creator.bias;
    next.push(refreshed);
    console.log(`updated @${creator.handle}  followers=${refreshed.followers}  quality=${refreshed.dataQuality}`);
  } catch (err) {
    console.error(`kept @${creator.handle}: ${(err as Error).message}`);
    next.push(creator);
  }
}

doc.creators = next;
doc.capturedAt = new Date().toISOString();
writeFileSync(path, JSON.stringify(doc, null, 2) + "\n");
console.log(`wrote ${path}`);
