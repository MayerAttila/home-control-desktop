import test from "node:test";
import assert from "node:assert/strict";
import downloads from "../electron/downloads.cjs";
import gateway from "../electron/api-client.cjs";
const token = "x".repeat(40);
const env = { HC_API_URL: "https://jetson.example:8443", HC_API_TOKEN: token };
test("Only v1 routes receive a client token, raw uploads, validated paths and hashes", async () => {
  const calls = [];
  const api = downloads(
    gateway.create(env, async (url, o) => {
      calls.push({ url, ...o });
      return Response.json({ items: [], accepted: true });
    }),
  );
  assert.deepEqual((await api("list")).items, []);
  const bytes = Uint8Array.of(100, 101).buffer;
  assert.ok((await api("add", { bytes, folder: "movies" })).ok);
  assert.ok((await api("stop", { hash: "a".repeat(64) })).ok);
  assert.ok((await api("start", { hash: "a".repeat(40) })).ok);
  for (const [act, input] of [
    ["login", {}],
    ["stop", { hash: "all" }],
    ["add", { folder: "../", bytes }],
    ["add", { folder: "series", bytes: new ArrayBuffer(0) }],
  ])
    assert.ok((await api(act, input)).error);
  assert.deepEqual(
    calls.map((c) => c.url),
    [
      "transfers",
      "uploads/movies",
      "transfers/control",
      "transfers/control",
    ].map((p) => env.HC_API_URL + "/api/v1/media/" + p),
  );
  assert.equal(calls[1].body, bytes);
  assert.equal(calls[1].headers["Content-Type"], "application/octet-stream");
  for (const c of calls) {
    assert.equal(c.headers.Authorization, "Bearer " + token);
    assert.equal(c.redirect, "error");
    assert.ok(!c.headers.Cookie);
  }
});
test("Missing settings stay offline and invalid settings never leak the token", async () => {
  let called = false;
  for (const cfg of [
    {},
    { HC_MEDIA_TOKEN: token },
    { ...env, HC_API_URL: "http://example.org" },
    { ...env, HC_API_URL: "https://example.org/path" },
  ]) {
    const r = await downloads(
      gateway.create(cfg, () => {
        called = true;
      }),
    )("list");
    assert.ok(r.offline || r.error);
  }
  assert.equal(called, false);
});
test("Concurrent reads share a request, errors remain retryable", async () => {
  let n = 0;
  const client = gateway.create(env, async () => {
    n++;
    return Response.json({ error: { message: "offline" } }, { status: 503 });
  });
  const read = () =>
    assert.rejects(client.request("monitor/status"), /offline/);
  await Promise.all([read(), read()]);
  assert.equal(n, 1);
  await read();
  assert.equal(n, 2);
});
