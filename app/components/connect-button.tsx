"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useDemo } from "@/components/demo-store";
import { WalletReadyState, type WalletName } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import { useEffect, useMemo, useRef, useState } from "react";

export function ConnectButton() {
  const { mode } = useDemo();
  const { wallets, wallet, select, connect, disconnect, connected, connecting, publicKey } = useWallet();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<WalletName | null>(null);

  const ordered = useMemo(() => {
    const seen = new Set<string>();
    return [...wallets]
      .sort((a, b) => rank(a.adapter.name) - rank(b.adapter.name))
      .filter((w) => {
        if (seen.has(w.adapter.name)) return false;
        seen.add(w.adapter.name);
        return true;
      });
  }, [wallets]);

  useEffect(() => {
    if (!pending.current || wallet?.adapter.name !== pending.current || connected || connecting) return;
    const name = pending.current;
    pending.current = null;
    connect().catch((err: Error) => setError(err.message || `Couldn't open ${name}.`));
  }, [wallet, connected, connecting, connect]);

  if (mode === "demo") return null;

  const label = connected && publicKey
    ? `${publicKey.toBase58().slice(0, 4)}…${publicKey.toBase58().slice(-4)}`
    : connecting
      ? "Connecting"
      : "Connect";

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => (connected ? disconnect().catch(() => undefined) : setOpen(true))}
      >
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Connect a wallet</DialogTitle>
          <DialogDescription>
            Solflare is the wallet this app is built around. Switch it to Devnet before you sign. The app talks to devnet only.
          </DialogDescription>
          <ul className="mt-4 space-y-2">
            {ordered.map((w) => {
              const ready = w.readyState === WalletReadyState.Installed || w.readyState === WalletReadyState.Loadable;
              const solflare = w.adapter.name === "Solflare";
              return (
                <li key={w.adapter.name}>
                  <button
                    className="flex w-full items-center justify-between rounded-xl border border-border bg-card-2 px-3 py-3 text-left hover:border-long/50"
                    onClick={() => {
                      setError(null);
                      if (!ready && solflare) {
                        window.open("https://solflare.com/download", "_blank", "noopener");
                        return;
                      }
                      pending.current = w.adapter.name;
                      select(w.adapter.name);
                      setOpen(false);
                    }}
                  >
                    <span className="flex items-center gap-2">
                      {w.adapter.icon ? (
                        // Wallet icons are data URLs from the adapter.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={w.adapter.icon} alt="" className="size-6 rounded" />
                      ) : null}
                      <span>{w.adapter.name}</span>
                      {solflare ? (
                        <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[10px] uppercase tracking-wide text-gold">
                          Recommended
                        </span>
                      ) : null}
                    </span>
                    <span className="text-xs text-muted">{walletStatus(w.readyState, solflare)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {error ? <p className="mt-3 text-sm text-short">{error}</p> : null}
          <p className="mt-4 text-xs text-muted">
            No extension in this browser is fine. Solflare can open a web popup, and Demo mode needs no wallet at all.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}

function walletStatus(state: WalletReadyState, solflare: boolean) {
  if (state === WalletReadyState.Installed) return "Installed";
  if (state === WalletReadyState.Loadable) return solflare ? "Web wallet" : "Available";
  return solflare ? "Install" : "Not detected";
}

function rank(name: string) {
  if (name === "Solflare") return 0;
  if (name === "Phantom") return 1;
  return 2;
}
