import { MarketView } from "@/components/market-view";

export default async function MarketPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  return <MarketView handle={handle} />;
}
