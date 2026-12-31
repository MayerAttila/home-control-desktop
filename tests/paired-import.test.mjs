import test from "node:test";
import assert from "node:assert/strict";
import direct from "../electron/media/paired-import.cjs";

test("Jetson preview requires the selected administrator before contacting the API", async () => {
  const selection = new Map([["a", { file: "clip.mkv", bytes: 40 }]]);
  for (const access of [
    { allowed: false, owner: "me" },
    { allowed: true, owner: "different" },
  ]) {
    let opened = false;
    const run = direct(
      { request: async (a) => (a === "profile" ? { active: "me" } : access) },
      {},
      () => {
        opened = true;
      },
    );
    await assert.rejects(
      run("preview", { rows: [{ key: "a" }] }, selection),
      /adminisztrátor/,
    );
    assert.equal(opened, false);
  }
});
