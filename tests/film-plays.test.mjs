import test from "node:test";
import assert from "node:assert/strict";
import handler, { config, eligible, record } from "../netlify/edge-functions/film-plays.js";

const origin = "https://ysabelsociety.com";
const browser = "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Instagram 460.0";
const path = "/films/ysabel-v1/720/f002.m4s";
const visit = (url = origin + path, headers = {}, method = "GET") =>
  new Request(url, { method, headers: { "user-agent": browser, ...headers } });

test("accept only the same early segment for all three renditions", () => {
  for (const resolution of [432, 720, 1080]) {
    const segment = path.replace("720", String(resolution));
    assert.ok(config.path.includes(segment));
    assert.ok(eligible(visit(origin + segment)));
  }
  for (const fragment of ["f000", "f001", "f003", "f230"]) {
    assert.equal(eligible(visit(origin + path.replace("f002", fragment))), false);
  }
  assert.ok(eligible(visit(undefined, { range: "bytes=0-99999" })));
  assert.equal(eligible(visit("https://preview.example" + path)), false);
  assert.equal(eligible(visit(undefined, {}, "HEAD")), false);
  for (const headers of [
    { "user-agent": "Mozilla/5.0 (Googlebot/2.1)" }, { "user-agent": "curl/8.6" },
    { "user-agent": "Mozilla/5.0 HeadlessChrome/159" }, { "sec-purpose": "prefetch" },
    { "sec-fetch-site": "cross-site" }, { range: "bytes=123-456" },
  ]) assert.equal(eligible(visit(undefined, headers)), false);
});

test("a missing segment does not count, and the aggregate cannot be set by visitors", async () => {
  const failure = new Response(null, { status: 404 });
  const context = { next: () => failure, waitUntil: () => assert.fail("no metric on failure") };
  assert.equal(await handler(visit(), context), failure);
  assert.equal((await handler(visit(origin + "/api/documentary-plays", {}, "POST"), context)).status, 405);
});

test("concurrent increments preserve the first timestamp and only an aggregate", async () => {
  let current = null;
  const storage = {
    async getWithMetadata() { return current; },
    async setJSON(_key, data, conditions) {
      if (current ? conditions.onlyIfMatch !== current.etag : !conditions.onlyIfNew) return { modified: false };
      current = { data, etag: String(data.count) };
      return { modified: true };
    },
  };
  await Promise.all([1, 2, 3, 4].map(t => record(storage, t)));
  assert.deepEqual(current.data, { count: 4, since: 1 });
});
