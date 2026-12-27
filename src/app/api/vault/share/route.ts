import { MAX_SHARE_BYTES } from "@/lib/vault/share";

// Transient, single-process storage. A restart invalidates outstanding links.
const links = new Map<string, { bytes: ArrayBuffer; expires: number }>();
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function POST(req: Request) {
  const hours = Number(new URL(req.url).searchParams.get("hours"));
  if (![1, 24, 168].includes(hours) || req.headers.get("content-type") !== "application/octet-stream") {
    return new Response(null, { status: 400 });
  }
  const size = Number(req.headers.get("content-length"));
  if (!Number.isSafeInteger(size) || size < 29 || size > MAX_SHARE_BYTES) {
    return new Response(null, { status: 413 });
  }
  const bytes = await req.arrayBuffer();
  if (bytes.byteLength !== size) return new Response(null, { status: 400 });
  let used = 0;
  for (const [token, item] of links) {
    if (item.expires <= Date.now()) links.delete(token);
    else used += item.bytes.byteLength;
  }
  if (links.size >= 256 || used + size > 64 * 1024 * 1024) {
    return new Response(null, { status: 503 });
  }
  const token = crypto.randomUUID();
  const ttl = hours * 3600000;
  const expires = Date.now() + ttl;
  links.set(token, { bytes, expires });
  setTimeout(() => links.delete(token), ttl).unref();
  return Response.json({ token, expiresAt: new Date(expires).toISOString() }, { headers });
}

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const item = links.get(token);
  if (!item || item.expires <= Date.now()) {
    links.delete(token);
    return new Response(null, { status: 404, headers });
  }
  return new Response(item.bytes, {
    headers: { ...headers, "Content-Type": "application/octet-stream", "X-Expires": String(item.expires) },
  });
}
