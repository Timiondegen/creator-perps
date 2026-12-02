import * as anchor from "@coral-xyz/anchor";
import { ASSOCIATED_TOKEN_PROGRAM_ID, getAccount, getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import BN from "bn.js";
import { assert } from "chai";
import { readFileSync } from "fs";

const idl = JSON.parse(readFileSync("target/idl/creator_perps.json", "utf8"));

const U = (n: number) => new BN(n).mul(new BN(1_000_000));

describe("creator perps", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = new anchor.Program(idl as anchor.Idl, provider);
  const admin = provider.wallet;
  const programId = program.programId;

  const [config] = anchor.web3.PublicKey.findProgramAddressSync([Buffer.from("config")], programId);
  const mint = anchor.web3.Keypair.generate();
  const vault = anchor.web3.Keypair.generate();
  const other = anchor.web3.Keypair.generate();

  const market = (handle: string) =>
    anchor.web3.PublicKey.findProgramAddressSync([Buffer.from("market"), Buffer.from(handle)], programId)[0];
  const position = (m: anchor.web3.PublicKey, owner: anchor.web3.PublicKey) =>
    anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("position"), m.toBuffer(), owner.toBuffer()],
      programId,
    )[0];
  const prediction = (handle: string, id: number) =>
    anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("prediction"), Buffer.from(handle), Buffer.from(new BN(id).toArrayLike(Buffer, "le", 8))],
      programId,
    )[0];
  const bet = (p: anchor.web3.PublicKey, user: anchor.web3.PublicKey) =>
    anchor.web3.PublicKey.findProgramAddressSync([Buffer.from("bet"), p.toBuffer(), user.toBuffer()], programId)[0];

  const ata = (owner: anchor.web3.PublicKey) =>
    getAssociatedTokenAddressSync(mint.publicKey, owner, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);

  async function bal(owner: anchor.web3.PublicKey) {
    const account = await getAccount(provider.connection, ata(owner));
    return BigInt(account.amount.toString());
  }

  it("trades a creator perp and settles a 24h market", async () => {
    await program.methods
      .initialize(admin.publicKey, true, U(5_000), new BN(365 * 24 * 60 * 60))
      .accounts({
        admin: admin.publicKey,
        config,
        mint: mint.publicKey,
        vault: vault.publicKey,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .signers([mint, vault])
      .rpc();

    await program.methods
      .seedVault(U(1_000_000))
      .accounts({
        admin: admin.publicKey,
        config,
        mint: mint.publicKey,
        vault: vault.publicKey,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();

    await program.methods
      .faucet()
      .accounts({
        user: admin.publicKey,
        config,
        mint: mint.publicKey,
        userToken: ata(admin.publicKey),
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .rpc();
    assert.equal(await bal(admin.publicKey), 5_000_000_000n);

    const inno = market("inno_sol");
    await program.methods
      .createMarket("inno_sol", "INNO-PERP", 3, 800, 10)
      .accounts({
        admin: admin.publicKey,
        config,
        market: inno,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .rpc();

    const price = new BN(129_400_000);
    await program.methods
      .updatePrice("inno_sol", price, false)
      .accounts({ authority: admin.publicKey, config, market: inno })
      .rpc();

    let rejected = false;
    try {
      await program.methods
        .openPosition("inno_sol", 0, U(500), 4)
        .accounts({
          owner: admin.publicKey,
          config,
          market: inno,
          position: position(inno, admin.publicKey),
          mint: mint.publicKey,
          vault: vault.publicKey,
          userToken: ata(admin.publicKey),
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .rpc();
    } catch (err) {
      rejected = JSON.stringify(err).includes("LeverageTooHigh");
    }
    assert.isTrue(rejected, "4x should be rejected");

    await program.methods
      .openPosition("inno_sol", 0, U(500), 3)
      .accounts({
        owner: admin.publicKey,
        config,
        market: inno,
        position: position(inno, admin.publicKey),
        mint: mint.publicKey,
        vault: vault.publicKey,
        userToken: ata(admin.publicKey),
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .rpc();

    const afterOpen = await bal(admin.publicKey);
    assert.equal(afterOpen, 5_000_000_000n - 501_500_000n);

    await program.methods
      .updatePrice("inno_sol", new BN(142_340_000), false)
      .accounts({ authority: admin.publicKey, config, market: inno })
      .rpc();

    await program.methods
      .closePosition("inno_sol")
      .accounts({
        owner: admin.publicKey,
        config,
        market: inno,
        position: position(inno, admin.publicKey),
        mint: mint.publicKey,
        vault: vault.publicKey,
        userToken: ata(admin.publicKey),
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();

    const afterClose = await bal(admin.publicKey);
    const gained = afterClose - afterOpen;
    // 10% index move, plus the 1% mark premium from a book that is only long.
    assert.isAtLeast(Number(gained), 666_000_000);
    assert.isAtMost(Number(gained), 667_000_000);

    await program.methods
      .updatePrice("inno_sol", price, false)
      .accounts({ authority: admin.publicKey, config, market: inno })
      .rpc();
    await program.methods
      .openPosition("inno_sol", 0, U(500), 3)
      .accounts({
        owner: admin.publicKey,
        config,
        market: inno,
        position: position(inno, admin.publicKey),
        mint: mint.publicKey,
        vault: vault.publicKey,
        userToken: ata(admin.publicKey),
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .rpc();

    let banded = false;
    try {
      await program.methods
        .updatePrice("inno_sol", new BN(400_000_000), false)
        .accounts({ authority: admin.publicKey, config, market: inno })
        .rpc();
    } catch (err) {
      banded = JSON.stringify(err).includes("PriceBand");
    }
    assert.isTrue(banded, "a 3x jump should hit the circuit breaker");

    await program.methods
      .updatePrice("inno_sol", new BN(70_000_000), false)
      .accounts({ authority: admin.publicKey, config, market: inno })
      .rpc();

    const sig = await provider.connection.requestAirdrop(other.publicKey, 1_000_000_000);
    await provider.connection.confirmTransaction(sig, "confirmed");
    await program.methods
      .faucet()
      .accounts({
        user: other.publicKey,
        config,
        mint: mint.publicKey,
        userToken: ata(other.publicKey),
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .signers([other])
      .rpc();

    const beforeLiq = await bal(other.publicKey);
    await program.methods
      .liquidate("inno_sol")
      .accounts({
        liquidator: other.publicKey,
        owner: admin.publicKey,
        config,
        market: inno,
        position: position(inno, admin.publicKey),
        mint: mint.publicKey,
        vault: vault.publicKey,
        liquidatorToken: ata(other.publicKey),
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .signers([other])
      .rpc();
    const bounty = (await bal(other.publicKey)) - beforeLiq;
    assert.isAtLeast(Number(bounty), 1_000_000);

    const pred = prediction("inno_sol", 7);
    const expiry = Math.floor(Date.now() / 1000) + 3;
    await program.methods
      .createPrediction("inno_sol", new BN(7), 0, new BN(1_000), new BN(expiry))
      .accounts({
        admin: admin.publicKey,
        config,
        prediction: pred,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .rpc();

    const buy = (user: anchor.web3.PublicKey, side: number, signers: anchor.web3.Keypair[]) =>
      program.methods
        .buyPrediction("inno_sol", new BN(7), side, U(100))
        .accounts({
          user,
          config,
          prediction: pred,
          bet: bet(pred, user),
          mint: mint.publicKey,
          vault: vault.publicKey,
          userToken: ata(user),
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers(signers)
        .rpc();

    await buy(admin.publicKey, 0, []);
    await buy(other.publicKey, 1, [other]);
    await new Promise((resolve) => setTimeout(resolve, 4000));

    await program.methods
      .settlePrediction("inno_sol", new BN(7), new BN(5_000))
      .accounts({ authority: admin.publicKey, config, prediction: pred })
      .rpc();

    const beforeClaim = await bal(admin.publicKey);
    await program.methods
      .claimPrediction("inno_sol", new BN(7))
      .accounts({
        user: admin.publicKey,
        config,
        prediction: pred,
        bet: bet(pred, admin.publicKey),
        mint: mint.publicKey,
        vault: vault.publicKey,
        userToken: ata(admin.publicKey),
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .rpc();
    const claimed = (await bal(admin.publicKey)) - beforeClaim;
    assert.equal(Number(claimed), 200_000_000);
  });
});
