"use client";

import { DemoProvider } from "@/components/demo-store";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import { RPC_URL } from "@/lib/program";
import { useMemo, type ReactNode } from "react";

const endpoint = RPC_URL;

export function Providers({ children }: { children: ReactNode }) {
  const wallets = useMemo(
    () => [
      new SolflareWalletAdapter({ network: WalletAdapterNetwork.Devnet }),
      new PhantomWalletAdapter(),
    ],
    [],
  );
  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <DemoProvider>{children}</DemoProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
