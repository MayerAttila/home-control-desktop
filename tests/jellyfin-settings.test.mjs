import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import settings from "../electron/media/jellyfin-settings.cjs";

test("Jellyfin sessions are isolated per LAN server", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hc-jf-settings-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const set = (value) => writeFileSync(join(dir, "jellyfin-url.txt"), value);
  const local = settings(dir);
  assert.deepEqual(local, { vault: "jellyfin-session.bin" });
  set("http://10.1.2.3:8096/\n");
  const remote = settings(dir);
  assert.equal(remote.serverUrl, "http://10.1.2.3:8096");
  assert.notEqual(remote.vault, local.vault);
  set(remote.serverUrl);
  assert.deepEqual(settings(dir), remote);
  set("http://10.1.2.4:8096");
  assert.notEqual(settings(dir).vault, remote.vault);
  for (const invalid of [
    "",
    "http://example.org",
    "http://1.1.1.1",
    "http://user@10.1.2.3",
    "http://10.1.2.3/path",
    "file:///test",
  ]) {
    set(invalid);
    assert.throws(() => settings(dir));
  }
});
