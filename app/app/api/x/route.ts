import { fetchLiveBoard, snapshotBoard } from "@creator-perps/core";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Cache = { at: number; body: ReturnType<typeof snapshotBoard> };
const g = globalThis as typeof globalThis & { __creatorPerpsX?: Cache };

export async function GET(request: Request) {
  const token = process.env.X_BEARER_TOKEN?.trim();
  if (!token) return Response.json(snapshotBoard());

  const refresh = new URL(request.url).searchParams.get("refresh") === "1";
  const cached = g.__creatorPerpsX;
  if (!refresh && cached && Date.now() - cached.at < 60_000) {
    return Response.json(cached.body);
  }

  try {
    const body = await fetchLiveBoard(token);
    g.__creatorPerpsX = { at: Date.now(), body };
    return Response.json(body);
  } catch {
    return Response.json(snapshotBoard());
  }
}
