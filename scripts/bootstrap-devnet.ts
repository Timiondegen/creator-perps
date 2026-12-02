import * as anchor from "@coral-xyz/anchor";
import BN from "bn.js";
import { CREATORS, quoteCreator, scaleIndex } from "@creator-perps/core";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { readFileSync } from "node:fs";

const idl = JSON.parse(readFileSync("target/idl/creator_perps.json", "utf8"));

/**
 * Initialize Creator Perps on whatever cluster ANCHOR_PROVIDER_URL points at.
 * The program must already be deployed (`anchor deploy`).
 * The wallet is keys/deployer.json unless ANCHOR_WALLET says otherwise.
 */
async function main() {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = new anchor.Program(idl as anchor.Idl, provider);
  const admin = provider.wallet.publicKey;
  const connection = provider.connection;
  const [config] = anchor.web3.PublicKey.findProgramAddressSync([Buffer.from("config")], program.programId);

  const info = await connection.getAccountInfo(program.programId);
  if (!info) {
    throw new Error(
      `Program ${program.programId.toBase58()} is not on this cluster. Fund the deployer, then run: anchor deploy`,
    );
  }

  const lamports = await connection.getBalance(admin);
  if (lamports < 500_000_000) {
    console.log("Requesting an airdrop. Devnet often rate-limits this.");
    const sig = await connection.requestAirdrop(admin, 1_000_000_000);
    await connection.confirmTransaction(sig, "confirmed");
  }

  const existing = await connection.getAccountInfo(config);
  const mint = anchor.web3.Keypair.generate();
  const vault = anchor.web3.Keypair.generate();
  if (!existing) {
    await program.methods
      .initialize(admin, true, new BN(2_000_000_000), new BN(60 * 60))
      .accounts({
        admin,
        config,
        mint: mint.publicKey,
        vault: vault.publicKey,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .signers([mint, vault])
      .rpc();
    await program.methods
      .seedVault(new BN(1_000_000_000_000))
      .accounts({
        admin,
        config,
        mint: mint.publicKey,
        vault: vault.publicKey,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();
    console.log("initialized", config.toBase58());
  } else {
    console.log("config already exists", config.toBase58());
  }

  for (const creator of CREATORS) {
    const [market] = anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("market"), Buffer.from(creator.handle)],
      program.programId,
    );
    const have = await connection.getAccountInfo(market);
    if (!have) {
      await program.methods
        .createMarket(creator.handle, creator.ticker, 3, 800, 10)
        .accounts({
          admin,
          config,
          market,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .rpc();
      console.log("market", creator.ticker);
    }
    const quote = quoteCreator(creator);
    const price = new BN(scaleIndex(quote.index).toString());
    try {
      await program.methods
        .updatePrice(creator.handle, price, true)
        .accounts({ authority: admin, config, market })
        .rpc();
    } catch (err) {
      console.error(`price @${creator.handle}: ${(err as Error).message.split("\n")[0]}`);
    }
  }
  console.log("bootstrap finished");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
