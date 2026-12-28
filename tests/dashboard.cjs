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
  await wait(200);
  assert(
    await run(`(() => {
    const row=document.querySelector('#weather-place').parentElement.parentElement
    const centers=[...row.children,...row.querySelectorAll(':scope > div:first-child > *')].map(e=>{const r=e.getBoundingClientRect();return r.top+r.height/2})
    return Math.max(...centers)-Math.min(...centers)<2
  })()`),
    "Weather details should share one row",
  );
  assert(
    await run(
      "document.body.innerText.includes('17 °C') && !document.body.innerText.includes('Mintaváros') && !localStorage.homeWeatherPlace",
    ),
  );
  await run("document.querySelector('#weather-place').click()");
  await wait(100);
  assert.equal(
    await run("document.querySelector('input[name=city]').value"),
    "Mintaváros",
  );
  assert(
    !(await run(
      "document.body.innerText.includes('ipwho.is') || document.body.innerText.includes('Automatikus hely kikapcsolása')",
    )),
  );
  await run(
    "const city=document.querySelector('input[name=city]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(city,'Teszt');city.dispatchEvent(new Event('input',{bubbles:true}));city.form.requestSubmit()",
  );
  await wait(150);
  await run(
    "Array.from(document.querySelectorAll('button')).find(b=>b.innerText.includes('Tesztváros')).click()",
  );
  await wait(150);
  assert(await run("document.body.innerText.includes('17 °C')"));

  await run(
    `document.querySelector('[aria-label="Teszt TV kedvenc"]').click()`,
  );
  await run(
    `document.querySelector('[aria-label="Teszt TV beállításai"]').click()`,
  );
  await run(
    `document.querySelector('input[name=room]').value="Nappali";document.querySelector('input[name=room]').form.requestSubmit()`,
  );
  await wait(100);
  assert(await run("JSON.parse(localStorage.homeDevices)['tv:demo'].favorite"));
  const { ipcMain } = require("electron");
  ipcMain.removeHandler("weather");
  ipcMain.handle("weather", () => {
    throw Error("Offline test");
  });
  await run(
    `document.querySelector('[aria-label="Időjárás frissítése"]').click()`,
  );
  await wait(150);
  assert(
    await run(
      "document.body.innerText.includes('17 °C') && document.body.innerText.includes('A frissítés nem sikerült')",
    ),
  );
  await win.loadURL(win.webContents.getURL());
  await ready();
  assert(await run("document.body.innerText.includes('Nappali')"));
  assert(await run("!document.body.innerText.includes('Tesztváros')"));
  await run("document.querySelector('#weather-place').click()");
  await wait(100);
  assert.equal(
    await run("document.querySelector('input[name=city]').value"),
    "Tesztváros",
  );
  await run(
    "Array.from(document.querySelectorAll('button')).find(b=>b.innerText.includes('Mentett hely törlése')).click()",
  );
  await wait(100);
  assert(await run("!localStorage.homeWeatherPlace"));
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
  await run(
    "Array.from(document.querySelectorAll('article button')).find(b=>b.innerText.includes('Teszt TV')).click()",
  );
  await wait(350);
  assert(
    await run(
      "document.body.innerText.includes('HDMI 1') && document.body.innerText.includes('Kezdőlap') && document.querySelector('input[type=range]').value==='23'",
    ),
  );
  await run("document.querySelector('[aria-label=Fel]').click()");
  await run(
    "document.querySelector('input[name=shortcut]').form.requestSubmit()",
  );
  await wait(100);
  assert(
    await run("JSON.parse(localStorage['tvApps:demo'])[0].id==='demo.player'"),
  );
  assert(
    await run(
      "document.querySelector('input[type=range]').getBoundingClientRect().bottom < innerHeight",
    ),
  );
  const power = () =>
    run("document.querySelector('#remote-power').getAttribute('aria-label')");
  assert.equal(await power(), "Kikapcsolás");
  for (const next of ["Bekapcsolás", "Kikapcsolás"]) {
    await run("document.querySelector('#remote-power').click()");
    for (let i = 0; i < 50 && (await power()) !== next; i++) await wait(100);
    assert.equal(await power(), next);
  }
};
