import * as anchor from "@coral-xyz/anchor";
import BN from "bn.js";
import { CREATORS, quoteCreator, scaleIndex } from "@creator-perps/core";
import { readFileSync } from "node:fs";

const idl = JSON.parse(readFileSync("target/idl/creator_perps.json", "utf8"));

/**
 * Push the current mindshare print on chain.
 * Signs with ANCHOR_WALLET (the oracle key, or the admin).
 *
 *   ANCHOR_PROVIDER_URL=https://api.devnet.solana.com ANCHOR_WALLET=keys/oracle.json npm run keeper
 */
async function main() {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = new anchor.Program(idl as anchor.Idl, provider);
  const [config] = anchor.web3.PublicKey.findProgramAddressSync([Buffer.from("config")], program.programId);

  for (const creator of CREATORS) {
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
      console.log(`@${creator.handle}  ${quote.index.toFixed(1)}  ${sig}`);
    } catch (err) {
      console.error(`skip @${creator.handle}: ${(err as Error).message.split("\n")[0]}`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
