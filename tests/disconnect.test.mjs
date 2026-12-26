import { test } from "node:test";
import assert from "node:assert/strict";
import display from "../electron/media/disconnect.cjs";
function path(type) {
  const p = Buffer.alloc(72);
  p.writeUInt32LE(type, 36);
  return p;
}
const tv = path(15),
  monitor = path(5),
  internal = path(0x80000000);
test("Keep local displays and validate before applying", async () => {
  const flags = [];
  let paths = [internal, tv, monitor];
  const result = await display.disconnect({
    read: () => ({ paths }),
    set(n, bytes, count, modes, flag) {
      assert.equal(n, 2);
      assert.deepEqual(bytes, Buffer.concat([internal, monitor]));
      flags.push(flag);
      if (flag === 0xa0) paths = [internal, monitor];
      return 0;
    },
  });
  assert.deepEqual(flags, [0x60, 0xa0]);
  assert.match(result.message, /leállt/);
});
test("Do not change ambiguous or unsafe configurations", async () => {
  for (const paths of [[monitor], [tv], [tv, monitor, tv], []]) {
    await display.disconnect({
      read: () => ({ paths }),
      set: () => assert.fail(),
    });
  }
  let calls = 0;
  const result = await display.disconnect({
    read: () => ({ paths: [monitor, tv] }),
    set: () => ++calls,
  });
  assert.equal(calls, 1);
  assert.ok(result.error);
});
