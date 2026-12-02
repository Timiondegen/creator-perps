"use client";

import { ConnectButton } from "@/components/connect-button";
import { useDemo, type Mode } from "@/components/demo-store";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Markets" },
  { href: "/predict", label: "Predict" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/live", label: "On X" },
];

export function Header() {
  const path = usePathname();
  const demo = useDemo();
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-[#090a08]/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <Link href="/" className="font-display text-xl leading-none">
          Creator Perps
        </Link>
        <nav className="ml-2 hidden items-center gap-1 sm:flex">
          {links.map((l) => {
            const on = l.href === "/" ? path === "/" : path.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`rounded-full px-3 py-1.5 text-sm ${on ? "bg-white/10" : "text-muted hover:text-foreground"}`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden items-center rounded-full border border-border p-0.5 text-xs sm:flex">
            <ModeButton mode="demo" current={demo.mode} onClick={demo.setMode} />
            <ModeButton mode="devnet" current={demo.mode} onClick={demo.setMode} />
          </div>
          {demo.mode === "demo" ? (
            <span className="num text-xs text-muted sm:text-sm">{money(demo.cash)} USDC</span>
          ) : (
            <span className="text-xs text-gold">Devnet</span>
          )}
          <ConnectButton />
        </div>
      </div>
      <div className="flex items-center gap-2 border-t border-border px-4 py-2 sm:hidden">
        <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="shrink-0 rounded-full bg-white/5 px-3 py-1 text-xs">
              {l.label}
            </Link>
          ))}
        </div>
        <div className="flex shrink-0 rounded-full border border-border p-0.5 text-xs">
          <ModeButton mode="demo" current={demo.mode} onClick={demo.setMode} />
          <ModeButton mode="devnet" current={demo.mode} onClick={demo.setMode} />
        </div>
      </div>
      {demo.notice ? (
        <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2 text-sm">
          <p>{demo.notice}</p>
          <Button size="sm" variant="ghost" onClick={demo.clearNotice}>
            Dismiss
          </Button>
        </div>
      ) : null}
    </header>
  );
}

function ModeButton({ mode, current, onClick }: { mode: Mode; current: Mode; onClick: (m: Mode) => void }) {
  const on = mode === current;
  return (
    <button
      className={`rounded-full px-2.5 py-1 capitalize ${on ? "bg-long text-ink" : "text-muted"}`}
      onClick={() => onClick(mode)}
    >
      {mode}
    </button>
  );
}
