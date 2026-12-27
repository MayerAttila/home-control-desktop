import test from "node:test";
import assert from "node:assert/strict";
import create from "../electron/downloads.cjs";
test("Session, destination restrictions and qBittorrent 5.3 upload", async () => {
  const paths = [];
  const api = create(async (url, { headers, body, redirect }) => {
    assert.equal(redirect, "error");
    assert.equal(new URL(url).origin, "http://127.0.0.1:8080");
    const action = url.split("/").pop();
    paths.push(action);
    if (action === "login")
      return new Response("Ok.", {
        headers: { "set-cookie": "SID=test; HttpOnly" },
      });
    assert.equal(headers.Cookie, "SID=test");
    if (action === "add") {
      assert.equal(body.get("savepath"), "/data/series");
      assert.equal(body.get("torrents").size, 2);
      return Response.json({ success_count: 1 });
    }
    if (action === "info")
      return Response.json([{ name: "Example", secret: "hidden" }]);
    return new Response("");
  });
  assert.ok((await api("list")).offline);
  assert.ok((await api("login", { username: "demo", password: "example" })).ok);
  assert.equal((await api("list")).items[0].secret, undefined);
  const bytes = new Uint8Array([100, 101]).buffer;
  assert.ok((await api("add", { folder: "../", bytes })).error);
  assert.ok((await api("add", { folder: "series", bytes })).ok);
  assert.ok((await api("stop", { hash: "all" })).error);
  for (const action of ["stop", "start"])
    assert.ok((await api(action, { hash: "a".repeat(40) })).ok);
  await api("logout");
  assert.ok((await api("list")).offline);
  assert.deepEqual(paths, ["login", "info", "add", "stop", "start", "logout"]);
});
test("Expired session clears access", async () => {
  const api = create(async (url) =>
    url.endsWith("login")
      ? new Response("Ok.", { headers: { "set-cookie": "SID=test" } })
      : new Response("", { status: 403 }),
  );
  await api("login", { username: "demo", password: "example" });
  assert.ok((await api("list")).offline);
  assert.ok((await api("list")).offline);
});
