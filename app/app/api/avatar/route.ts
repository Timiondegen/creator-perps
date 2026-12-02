const ALLOWED = new Set(["pbs.twimg.com", "abs.twimg.com"]);

export async function GET(request: Request) {
  const src = new URL(request.url).searchParams.get("src");
  if (!src) return new Response("Missing src", { status: 400 });
  let target: URL;
  try {
    target = new URL(src);
  } catch {
    return new Response("Bad src", { status: 400 });
  }
  if (target.protocol !== "https:" || !ALLOWED.has(target.hostname)) {
    return new Response("Host not allowed", { status: 400 });
  }
  const upstream = await fetch(target, { next: { revalidate: 86_400 } });
  if (!upstream.ok) return new Response("Upstream failed", { status: 502 });
  const bytes = await upstream.arrayBuffer();
  return new Response(bytes, {
    headers: {
      "content-type": upstream.headers.get("content-type") || "image/jpeg",
      "cache-control": "public, max-age=86400",
    },
  });
}
