"use client";

import { PROGRAM_ID } from "@/lib/program";
import { AnchorProvider, BN, Program, type Idl } from "@coral-xyz/anchor";
import { ASSOCIATED_TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { Connection, PublicKey, SystemProgram, type Transaction } from "@solana/web3.js";

type Signer = {
  publicKey: PublicKey;
  signTransaction: <T extends Transaction>(tx: T) => Promise<T>;
  signAllTransactions: <T extends Transaction>(txs: T[]) => Promise<T[]>;
};

export async function tradeDevnet(req: {
  connection: Connection;
  signer: Signer | null;
  handle: string;
  side: 0 | 1;
  margin: number;
  leverage: number;
}): Promise<string> {
  if (!req.signer?.publicKey || !req.signer.signTransaction) {
    throw new Error("Connect Solflare on Devnet first. Demo mode does not need a wallet.");
  }
  const res = await fetch("/idl/creator_perps.json");
  if (!res.ok) {
    throw new Error("No program IDL in this build. Demo trading still works. Build the program, then bootstrap devnet.");
  }
  const idl = (await res.json()) as Idl;
  const provider = new AnchorProvider(req.connection as never, req.signer as never, { commitment: "confirmed" });
  const program = new Program(idl, provider) as unknown as {
    methods: {
      openPosition: (
        handle: string,
        side: number,
        margin: BN,
        leverage: number,
      ) => {
        accounts: (a: Record<string, PublicKey>) => { rpc: () => Promise<string> };
      };
    };
    account: { config: { fetch: (k: PublicKey) => Promise<{ mint: PublicKey; vault: PublicKey }> } };
  };
  const programId = new PublicKey(PROGRAM_ID);
  const [config] = PublicKey.findProgramAddressSync([Buffer.from("config")], programId);
  let cfg: { mint: PublicKey; vault: PublicKey };
  try {
    cfg = await program.account.config.fetch(config);
  } catch {
    throw new Error("This cluster has no Creator Perps config. Run npm run bootstrap from a funded devnet wallet.");
  }
  const [market] = PublicKey.findProgramAddressSync([Buffer.from("market"), Buffer.from(req.handle)], programId);
  const [position] = PublicKey.findProgramAddressSync(
    [Buffer.from("position"), market.toBuffer(), req.signer.publicKey.toBuffer()],
    programId,
  );
  const userToken = getAssociatedTokenAddressSync(cfg.mint, req.signer.publicKey);
  const margin = new BN(Math.round(req.margin * 1_000_000));
  const sig = await program.methods
    .openPosition(req.handle, req.side, margin, req.leverage)
    .accounts({
      owner: req.signer.publicKey,
      config,
      market,
      position,
      mint: cfg.mint,
      vault: cfg.vault,
      userToken,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
  return sig;
}
