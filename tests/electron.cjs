module.exports = async function smoke(win, show, stop) {
  const wc = win.webContents;
  const run = (s) => wc.executeJavaScript(s);
  const check = require("node:assert/strict");
  await require("./dashboard.cjs")(win, run);
  await run("document.querySelectorAll('nav button')[6].click()");
  check(await run("document.querySelectorAll('aside nav button').length===7"));
  const active = () =>
    run("document.querySelector('#mic').innerText.includes('leállítása')");
  check.equal(await active(), false);
  await run("document.querySelector('#mic').click()");
  for (let i = 0; i < 50 && !(await active()); i++)
    await new Promise((r) => setTimeout(r, 100));
  check.equal(await active(), true);
  win.close();
  check(!win.isVisible());
  show();
  check(await active());
  stop();
  await new Promise((r) => setTimeout(r, 300));
  check(!(await active()));
  await run("document.querySelectorAll('nav button')[1].click()");
  check(await run("document.body.innerText.includes('LG webOS')"));
  check((await run("window.desktop.tv('pair','invalid','')")).error);
  for (
    let i = 0;
    i < 30 &&
    !(await run("document.querySelector('#tv-list')?.options.length===2"));
    i++
  )
    await new Promise((r) => setTimeout(r, 50));
  check(
    await run(
      "document.querySelector('#tv-list').options[1].text.includes('Teszt TV')",
    ),
  );
  const tvMode = async (i) =>
    run(
      "document.querySelectorAll('[aria-label=\"TV funkciók\"] button')[" +
        i +
        "].click()",
    );
  await tvMode(2);
  check(await run("document.body.innerText.includes('Médiafájl küldése')"));
  check.equal((await run("window.desktop.media('status')")).active, false);
  await run("document.querySelectorAll('nav button')[2].click()");
  check(await run("!document.body.innerText.includes('Médiafájl küldése')"));
  await require("./library-ui.cjs")(run);
  await run("document.querySelectorAll('nav button')[1].click()");
  await tvMode(1);
  await run("document.querySelector('#disconnect-screen').click()");
  for (
    let i = 0;
    i < 20 &&
    !(await run(
      "document.body.innerText.includes('A képernyőtükrözés leállt.')",
    ));
    i++
  )
    await new Promise((r) => setTimeout(r, 50));
  check(
    await run("document.body.innerText.includes('A képernyőtükrözés leállt.')"),
  );
  check.equal((await run("window.desktop.media('status')")).active, false);
  check(await run("!!document.querySelector('#open-jellyfin')"));
  check.equal(
    (await run("window.desktop.media('jellyfin')")).message,
    "Jellyfin teszt",
  );
  console.log("Electron OK");
};
