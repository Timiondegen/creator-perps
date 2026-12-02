import { creatorByHandle, liquidationPrice, pnl } from "@creator-perps/core";
import { PROGRAM_ID } from "@/lib/program";
import published from "../../../../data/devnet.json";
import { AnchorProvider, Program, type Idl } from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { readFileSync } from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Raw = {
  owner: PublicKey;
  market: PublicKey;
  side: number;
  collateral: { toString(): string };
  notional: { toString(): string };
  entryPrice: { toString(): string };
  leverage: number;
};

type MarketRaw = {
  handle: string;
  symbol: string;
  indexPrice: { toString(): string };
  markPrice: { toString(): string };
};

const endpoint = process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com";

function readIdl() {
  const file = path.join(process.cwd(), "public/idl/creator_perps.json");
  return JSON.parse(readFileSync(file, "utf8")) as Idl;
}

export async function GET() {
  try {
    const connection = new Connection(endpoint, "confirmed");
    const programId = new PublicKey(PROGRAM_ID);
    const wallet = Keypair.generate();
    const provider = new AnchorProvider(
      connection as never,
      {
        publicKey: wallet.publicKey,
        signTransaction: async <T>(tx: T) => tx,
        signAllTransactions: async <T>(txs: T[]) => txs,
      } as never,
      { commitment: "confirmed" },
    );
    const program = new Program(readIdl(), provider) as unknown as {
      account: {
        market: { all: () => Promise<{ publicKey: PublicKey; account: MarketRaw }[]> };
        position: { all: () => Promise<{ publicKey: PublicKey; account: Raw }[]> };
      };
    };

    const markets = await program.account.market.all();
    let rows: { publicKey: PublicKey; account: Raw }[] = [];
    try {
      rows = await program.account.position.all();
    } catch {
      rows = [];
    }

    const byMarket = new Map(markets.map((row) => [row.publicKey.toBase58(), row]));
    const positions = rows.map((row) => {
      const market = byMarket.get(row.account.market.toBase58());
      const handle = market?.account.handle ?? "";
      const creator = creatorByHandle(handle);
      const entry = BigInt(row.account.entryPrice.toString());
      const mark = BigInt(market?.account.markPrice.toString() ?? "0");
      const collateral = BigInt(row.account.collateral.toString());
      const notional = BigInt(row.account.notional.toString());
      const pricePnl = pnl(row.account.side, notional, entry, mark);
      const liq = liquidationPrice(row.account.side, collateral, notional, entry);
      return {
        owner: row.account.owner.toBase58(),
        handle,
        symbol: market?.account.symbol ?? creator?.ticker ?? handle,
        name: creator?.name ?? handle,
        avatar: creator?.profileImageUrl ?? "",
        side: row.account.side,
        leverage: row.account.leverage,
        collateral: collateral.toString(),
        notional: notional.toString(),
        entry: entry.toString(),
        mark: mark.toString(),
        index: market?.account.indexPrice.toString() ?? "0",
        pnl: pricePnl.toString(),
        pnlPct: collateral === 0n ? 0 : Number(pricePnl) / Number(collateral),
        liq: liq.toString(),
      };
    });

    return Response.json({
      ok: true,
      cluster: "devnet",
      programId: programId.toBase58(),
      rpc: endpoint,
      config: published.config,
      mint: published.mint,
      positions,
    });
  } catch (err) {
    return Response.json(
      { ok: false, cluster: "devnet", programId: PROGRAM_ID, positions: [], error: err instanceof Error ? err.message : "Devnet read failed." },
      { status: 200 },
    );
  }
}
