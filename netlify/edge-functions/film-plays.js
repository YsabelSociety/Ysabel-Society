import { getStore } from "@netlify/blobs";

// One shared count across resolutions. f000 and f001 may preload before Play.
const key = "the-making-of-ysabel-v1";
const endpoint = "/api/documentary-plays";
const store = () => getStore({ name: "film-metrics", consistency: "strong" });

// One-time backfill from production Netlify Observability until the deployment
// at 2026-12-27T16:28:45.112Z. Successful f002.m4s GETs across all renditions:
// 47 Browser + 224 Page preview (includes Instagram's in-app browser).
// Omit Tools and Other. Subsequent requests are recorded separately in Blobs.
const beforeCounter = 47 + 224;

export function eligible(request) {
  const url = new URL(request.url);
  if (request.method !== "GET" || url.hostname !== "ysabelsociety.com") return false;
  if (!/^\/films\/ysabel-v1\/(432|720|1080)\/f002\.m4s$/.test(url.pathname)) return false;
  const headers = request.headers;
  const agent = headers.get("user-agent") || "";
  if (!/^(Mozilla\/|AppleCoreMedia\/)/i.test(agent)) return false;
  if (/bot\b|crawler|spider|headless|facebookexternalhit|meta-external|lighthouse|preview/i.test(agent)) return false;
  if (/prefetch|prerender/i.test([headers.get("purpose"), headers.get("sec-purpose")].join(" "))) return false;
  if (headers.get("sec-fetch-site") === "cross-site") return false;
  if (headers.has("range") && !/^bytes=0-/i.test(headers.get("range"))) return false;
  return true;
}

// Conditional updates prevent simultaneous requests from overwriting one another.
// No visitor identifiers, cookies or playback history are saved.
export async function record(storage, timestamp) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const old = await storage.getWithMetadata(key, { type: "json" });
    const next = { count: (old?.data.count ?? 0) + 1, since: old?.data.since ?? timestamp };
    const result = await storage.setJSON(key, next, old ? { onlyIfMatch: old.etag } : { onlyIfNew: true });
    if (result.modified) return;
    await new Promise(resolve => setTimeout(resolve, 10 + Math.random() * 45));
  }
  throw new Error("Documentary play counter busy");
}

export default async function filmPlays(request, context) {
  if (new URL(request.url).pathname === endpoint) {
    if (request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });
    const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
    try {
      const state = await store().get(key, { type: "json" });
      if (!Number.isSafeInteger(state?.count) || state.count < 0) {
        return new Response(null, { status: 503, headers });
      }
      return Response.json({ count: beforeCounter + state.count }, { headers });
    } catch {
      return new Response(null, { status: 503, headers });
    }
  }

  if (!eligible(request)) return;
  const timestamp = Date.now();
  const response = await context.next({ sendConditionalRequest: true });
  if (response.status === 200 || response.status === 206) {
    context.waitUntil(Promise.resolve().then(() => record(store(), timestamp))
      .catch(() => console.warn("Documentary counter write failed")));
  }
  return response;
}

export const config = {
  path: [
    "/api/documentary-plays",
    "/films/ysabel-v1/432/f002.m4s",
    "/films/ysabel-v1/720/f002.m4s",
    "/films/ysabel-v1/1080/f002.m4s",
  ],
  onError: "bypass",
};
