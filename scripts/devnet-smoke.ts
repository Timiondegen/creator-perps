import * as anchor from "@coral-xyz/anchor";
import BN from "bn.js";
import { getAccount, getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { Keypair, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

/**
 * Fresh devnet wallet: faucet test USDC, open a 3x INNO long, move the index, close, print PnL.
 * Then open a second long and leave it on chain so the app can show a live position.
 * The trader secret stays in keys/trader.json, which is gitignored.
 */
const idl = JSON.parse(readFileSync("target/idl/creator_perps.json", "utf8"));
const RPC = process.env.ANCHOR_PROVIDER_URL || "https://api.devnet.solana.com";

async function send(connection: anchor.web3.Connection, tx: Transaction, signers: Keypair[]) {
  tx.feePayer = signers[0].publicKey;
  const latest = await connection.getLatestBlockhash("confirmed");
  tx.recentBlockhash = latest.blockhash;
  const sig = await sendAndConfirmTransaction(connection, tx, signers, { commitment: "confirmed" });
  return sig;
}

async function main() {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = new anchor.Program(idl as anchor.Idl, provider);
  const connection = provider.connection;
  const deployer = (provider.wallet as anchor.Wallet).payer;
  const [config] = anchor.web3.PublicKey.findProgramAddressSync([Buffer.from("config")], program.programId);
  const cfg = await program.account.config.fetch(config);
  const mint = cfg.mint as anchor.web3.PublicKey;
  const vault = cfg.vault as anchor.web3.PublicKey;
  const [market] = anchor.web3.PublicKey.findProgramAddressSync(
    [Buffer.from("market"), Buffer.from("inno_sol")],
    program.programId,
  );

  mkdirSync("keys", { recursive: true });
  const traderPath = "keys/trader.json";
  const trader = existsSync(traderPath)
    ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(traderPath, "utf8")) as number[]))
    : Keypair.generate();
  if (!existsSync(traderPath)) writeFileSync(traderPath, JSON.stringify(Array.from(trader.secretKey)));

  const traderSol = await connection.getBalance(trader.publicKey);
  if (traderSol < 100_000_000) {
    const fund = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: deployer.publicKey,
        toPubkey: trader.publicKey,
        lamports: 200_000_000,
      }),
    );
    const fundSig = await send(connection, fund, [deployer]);
    console.log("funded trader", fundSig);
  }

  const ata = getAssociatedTokenAddressSync(mint, trader.publicKey, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  const position = (owner: anchor.web3.PublicKey) =>
    anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("position"), market.toBuffer(), owner.toBuffer()],
      program.programId,
    )[0];

  async function tokenBalance(ownerAta: anchor.web3.PublicKey) {
    try {
      const account = await getAccount(connection, ownerAta);
      return account.amount;
    } catch {
      return 0n;
    }
  }

  const faucetTx = await program.methods
    .faucet()
    .accounts({
      user: trader.publicKey,
      config,
      mint,
      userToken: ata,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .transaction();
  const faucetSig = await send(connection, faucetTx, [trader]);
  const afterFaucet = await tokenBalance(ata);
  console.log("faucet", faucetSig, "balance", afterFaucet.toString());

  const beforeOpen = afterFaucet;
  const openTx = await program.methods
    .openPosition("inno_sol", 0, new BN(500_000_000), 3)
    .accounts({
      owner: trader.publicKey,
      config,
      market,
      position: position(trader.publicKey),
      mint,
      vault,
      userToken: ata,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .transaction();
  const openSig = await send(connection, openTx, [trader]);
  const afterOpen = await tokenBalance(ata);
  const opened = await program.account.position.fetch(position(trader.publicKey));
  const entry = BigInt((opened.entryPrice as BN).toString());
  console.log("open", openSig, "entry", entry.toString(), "spent", (beforeOpen - afterOpen).toString());

  const bumped = new BN((entry * 110n / 100n).toString());
  const updateSig = await program.methods
    .updatePrice("inno_sol", bumped, false)
    .accounts({ authority: deployer.publicKey, config, market })
    .rpc();
  console.log("update", updateSig, "price", bumped.toString());

  const closeTx = await program.methods
    .closePosition("inno_sol")
    .accounts({
      owner: trader.publicKey,
      config,
      market,
      position: position(trader.publicKey),
      mint,
      vault,
      userToken: ata,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .transaction();
  const closeSig = await send(connection, closeTx, [trader]);
  const afterClose = await tokenBalance(ata);
  const returned = afterClose - afterOpen;
  const pnl = returned - 500_000_000n;
  console.log("close", closeSig, "returned", returned.toString(), "pnl", pnl.toString());

  const reopenTx = await program.methods
    .openPosition("inno_sol", 0, new BN(500_000_000), 3)
    .accounts({
      owner: trader.publicKey,
      config,
      market,
      position: position(trader.publicKey),
      mint,
      vault,
      userToken: ata,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .transaction();
  const reopenSig = await send(connection, reopenTx, [trader]);
  const live = await program.account.position.fetch(position(trader.publicKey));
  const liveEntry = BigInt((live.entryPrice as BN).toString());
  const liveMark = new BN((liveEntry * 108n / 100n).toString());
  const liveUpdateSig = await program.methods
    .updatePrice("inno_sol", liveMark, false)
    .accounts({ authority: deployer.publicKey, config, market })
    .rpc();
  console.log("live open", reopenSig, "mark update", liveUpdateSig);

  const pub = {
    cluster: "devnet",
    rpc: RPC,
    programId: program.programId.toBase58(),
    config: config.toBase58(),
    mint: mint.toBase58(),
    vault: vault.toBase58(),
    innoMarket: market.toBase58(),
    sampleTrader: trader.publicKey.toBase58(),
    closedTrade: { openSig, updateSig, closeSig, pnl: pnl.toString(), returned: returned.toString() },
  };
  writeFileSync("data/devnet.json", JSON.stringify(pub, null, 2) + "\n");
  console.log(JSON.stringify(pub, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
