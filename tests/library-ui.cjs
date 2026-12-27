const assert = require("node:assert/strict");
module.exports = async function testLibrary(run) {
  const wait = require("node:timers/promises").setTimeout;
  const click = async (text) => {
    await run(
      "Array.from(document.querySelectorAll('button')).find(b=>b.innerText.trim()===" +
        JSON.stringify(text) +
        ").click()",
    );
    await wait(100);
  };
  for (
    let i = 0;
    i < 40 && !(await run("document.body.innerText.includes('Tesztfilm')"));
    i++
  )
    await wait(50);
  assert(await run("document.body.innerText.includes('1 MiB szabad')"));
  await click("Sorozatok");
  assert(
    await run(
      "document.body.innerText.includes('Tesztsorozat')&&!document.body.innerText.includes('Tesztfilm')",
    ),
  );
  await click("Filmek");
  await run(
    "document.querySelector('[aria-label=\"Tesztfilm kedvenc\"]').click()",
  );
  await wait(100);
  await click("Kedvencek");
  assert(await run("document.body.innerText.includes('Tesztfilm')"));
  await run(
    "Array.from(document.querySelectorAll('button')).find(b=>b.innerText.includes('Tesztfilm')).click()",
  );
  await wait(100);
  assert(
    await run(
      "document.querySelector('dialog[open]').innerText.includes('Próba leírás')",
    ),
  );
  await run("document.querySelector('dialog [aria-label=Bezárás]').click()");
  await click("Importálás");
  assert(await run("document.body.innerText.includes('Teszt.mp4')"));
  await click("Mégse");
  await click("Mappa");
  assert(
    await run(
      "document.body.innerText.includes('Teszt.S01E02.mkv') && document.querySelectorAll('input[type=number]').length>=4",
    ),
  );

  await click("Előnézet");
  await click("Áthelyezés");
  const navigate = async (i) => {
    await run("document.querySelectorAll('nav button')[" + i + "].click()");
    await wait(100);
  };
  for (const i of [0, 1, 2, 3]) {
    await navigate(i);
    assert(
      await run(
        "document.querySelector('#import-status [role=progressbar]')?.getClientRects().length>0",
      ),
    );
  }
  assert(
    await run(
      "document.querySelector('#import-status').innerText.includes('Teszt.S01E02.mkv')",
    ),
  );
  const checkDone = async (text) => {
    for (let i = 0; i < 50; i++) {
      if (
        await run(
          "document.querySelector('#import-status')?.innerText.includes(" +
            JSON.stringify(text) +
            ")",
        )
      )
        return;
      await wait(100);
    }
    assert.fail(text);
  };
  await checkDone("Importálás kész");
  await navigate(2);
  assert(
    await run(
      "document.querySelector('#import-status').innerText.includes('2 / 2') && document.querySelector('#library-import').disabled===false",
    ),
  );
  await run("window.library.request('import',{partial:true})");
  await checkDone("Részleges import");
  await run("document.querySelector('#import-status button').click()");
  await wait(80);
  assert(await run("!document.querySelector('#import-status')"));
};
