const assert = require("node:assert/strict");
module.exports = async function dashboard(win, run) {
  const wait = require("node:timers/promises").setTimeout;
  const ready = async () => {
    for (let i = 0; i < 50; i++) {
      if (
        await run(
          "document.body.innerText.includes('Netflix') && document.body.innerText.includes('23')",
        )
      )
        return;
      await wait(60);
    }
    throw Error("Dashboard status missing");
  };
  await ready();
  await run(
    `document.querySelector('[aria-label="Teszt TV kedvenc"]').click()`,
  );
  await run(
    `document.querySelector('[aria-label="Teszt TV beállításai"]').click()`,
  );
  await run(
    `document.querySelector('input[name=room]').value="Nappali";document.querySelector('form').requestSubmit()`,
  );
  await wait(100);
  assert(await run("JSON.parse(localStorage.homeDevices)['tv:demo'].favorite"));
  await win.loadURL(win.webContents.getURL());
  await ready();
  assert(await run("document.body.innerText.includes('Nappali')"));
  await run(
    `Array.from(document.querySelectorAll('button')).find(b=>b.innerText==='Kedvencek').click()`,
  );
  await wait(100);
  assert.equal(
    await run(
      "Array.from(document.querySelectorAll('article')).filter(e=>e.getClientRects().length).length",
    ),
    1,
  );
};
