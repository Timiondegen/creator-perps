import { creatorByHandle, liquidationPrice, pnl } from "@creator-perps/core";
import { CONFIG_ADDRESS, PROGRAM_ID, RPC_URL, USDC_MINT } from "@/lib/program";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MARKET_DISC = "dbbed53700e3c69a";
const POSITION_DISC = "aabc8fe47a40f7d0";

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

type RpcAccount = { data: [string, string] };
type ProgramRow = { pubkey: string; account: RpcAccount };

/**
 * Read the devnet book with JSON-RPC fetch only.
 * Anchor and @solana/web3.js stay out of this module: on Vercel they were
 * external requires traced into the monorepo root, which is not installed
 * when the project root is `app`, and the function died before this handler.
 */
function encodeBase58(bytes: Uint8Array): string {
  const digits = [0];
  for (const byte of bytes) {
    let carry = byte;
    for (let i = 0; i < digits.length; i += 1) {
      carry += digits[i] << 8;
      digits[i] = carry % 58;
      carry = Math.floor(carry / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }
  let out = "";
  for (const byte of bytes) {
    if (byte !== 0) break;
    out += "1";
  }
  for (let i = digits.length - 1; i >= 0; i -= 1) out += B58[digits[i]];
  return out;
}

class Reader {
  private view: DataView;
  private offset = 0;

  constructor(private data: Uint8Array) {
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  }

  private take(size: number) {
    if (this.offset + size > this.data.length) throw new Error("Account data ended early.");
    const at = this.offset;
    this.offset += size;
    return at;
  }

  skip(size: number) {
    this.take(size);
  }

  u8() {
    return this.data[this.take(1)];
  }

  u16() {
    return this.view.getUint16(this.take(2), true);
  }

  u32() {
    return this.view.getUint32(this.take(4), true);
  }

  u64() {
    return this.view.getBigUint64(this.take(8), true);
  }

  pubkey() {
    const at = this.take(32);
    return encodeBase58(this.data.subarray(at, at + 32));
  }

  string() {
    const length = this.u32();
    const at = this.take(length);
    return new TextDecoder().decode(this.data.subarray(at, at + length));
  }
}

function disc(data: Uint8Array) {
  return [...data.subarray(0, 8)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function decodeMarket(data: Uint8Array) {
  const reader = new Reader(data);
  reader.skip(8);
  reader.skip(32);
  const handle = reader.string();
  const symbol = reader.string();
  const index = reader.u64();
  const mark = reader.u64();
  return { handle, symbol, index, mark };
}

function decodePosition(data: Uint8Array) {
  const reader = new Reader(data);
  reader.skip(8);
  const owner = reader.pubkey();
  const market = reader.pubkey();
  const side = reader.u8();
  const collateral = reader.u64();
  const notional = reader.u64();
  const entry = reader.u64();
  const leverage = reader.u8();
  return { owner, market, side, collateral, notional, entry, leverage };
}

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Devnet RPC returned HTTP ${res.status}.`);
  const body = (await res.json()) as { result?: T; error?: { message?: string } };
  if (body.error) throw new Error(body.error.message || "Devnet RPC rejected the read.");
  if (body.result === undefined) throw new Error("Devnet RPC returned no result.");
  return body.result;
}

function empty(error: string) {
  return Response.json({
    ok: false,
    cluster: "devnet",
    programId: PROGRAM_ID,
    config: CONFIG_ADDRESS,
    mint: USDC_MINT,
    rpc: RPC_URL,
    positions: [],
    error,
  });
}

export async function GET() {
  try {
    const rows = await rpc<ProgramRow[]>("getProgramAccounts", [
      PROGRAM_ID,
      { encoding: "base64", commitment: "confirmed" },
    ]);

    const markets = new Map<string, ReturnType<typeof decodeMarket>>();
    const positions = [];
    for (const row of rows) {
      const raw = row.account?.data?.[0];
      if (!raw) continue;
      const data = Uint8Array.from(Buffer.from(raw, "base64"));
      const kind = disc(data);
      if (kind === MARKET_DISC) markets.set(row.pubkey, decodeMarket(data));
      else if (kind === POSITION_DISC) positions.push({ pubkey: row.pubkey, ...decodePosition(data) });
    }

    const book = positions.map((position) => {
      const market = markets.get(position.market);
      const handle = market?.handle ?? "";
      const creator = creatorByHandle(handle);
      const mark = market?.mark ?? 0n;
      const pricePnl = pnl(position.side, position.notional, position.entry, mark);
      const liq = liquidationPrice(position.side, position.collateral, position.notional, position.entry);
      return {
        owner: position.owner,
        handle,
        symbol: market?.symbol || creator?.ticker || handle,
        name: creator?.name ?? handle,
        avatar: creator?.profileImageUrl ?? "",
        side: position.side,
        leverage: position.leverage,
        collateral: position.collateral.toString(),
        notional: position.notional.toString(),
        entry: position.entry.toString(),
        mark: mark.toString(),
        index: (market?.index ?? 0n).toString(),
        pnl: pricePnl.toString(),
        pnlPct: position.collateral === 0n ? 0 : Number(pricePnl) / Number(position.collateral),
        liq: liq.toString(),
      };
    });

    return Response.json({
      ok: true,
      cluster: "devnet",
      programId: PROGRAM_ID,
      rpc: RPC_URL,
      config: CONFIG_ADDRESS,
      mint: USDC_MINT,
      positions: book,
    });
  } catch (err) {
    return empty(err instanceof Error ? err.message : "Devnet read failed.");
  }
}
