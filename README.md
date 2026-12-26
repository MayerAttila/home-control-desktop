# Hangvezérlés

Önálló Electron-kliens Windowsra és Linuxra. Node.js 24 vagy 26 és npm szükséges.

- Első telepítés új gépen: `npm ci`
- Indítás: `npm start`
- Fordítás, mikrofon- és TV-tesztek: `npm test`
- Ablakpróba mesterséges hangforrással: `npm run test:electron`
- Csomagolás az aktuális rendszerre: `npm run package`

A mikrofon minden indításkor ki van kapcsolva. Ha a bemeneti eszközök neve nem látszik, először kapcsold be, majd állítsd le az alapértelmezett mikrofont. A helyiség és a bemenet kiválasztása helyben megmarad.

Az X elrejti az ablakot. A tálca menüjéből visszanyithatod, leállíthatod a mikrofont vagy kiléphetsz. Tálca nélkül indítsd újra ugyanazt a programot az ablak visszahívásához.

A kijelzés a pillanatnyi jel effektív értékéből számított relatív skála. Nincs hangrögzítés, hálózati hangtovábbítás vagy beszédfelismerés.

## Felépítés

A parent repóban a kliens helye `clients/desktop`. Az npm-parancsokat ebből a könyvtárból futtasd.

| Útvonal | Feladat |
| --- | --- |
| `electron/main.cjs` | Ablak, jogosultságok és alkalmazás-életciklus |
| `electron/preload.cjs`, `electron/ipc/` | A felület számára elérhető műveletek és a küldő ellenőrzése |
| `electron/tray/` | Tálcaikon és menü |
| `electron/television/` | LG webOS keresés, párosítás, vezérlés és ébresztés |
| `src/main.tsx`, `src/App.tsx` | React indítása és a panelek összeállítása |
| `src/features/` | Mikrofon, TV és helyiségbeállítás saját komponensekkel |
| `src/components/ui/` | Közös felületi elemek |
| `src/services/desktop.ts` | A preload műveleteinek TypeScript-típusai |
| `scripts/dev.mjs` | Vite indítása és az Electron újraindítása |
| `tests/` | Node-tesztek és Electron-ablakpróba |

A mikrofon és a tévé panelje lapváltáskor is megmarad. A TV hálózati műveleteit az Electron főfolyamata végzi. A kliens önállóan fut.

## Fejlesztés

Indítás a projekt mappájából: `npm run dev`. A Vite csak helyben fut (127.0.0.1, az első szabad port 5173-tól).
A Tailwind osztályokat a JSX-ben szerkeszd. Mentéskor a nézet automatikusan frissül.
A TSX teljes újratöltése leállítja a mikrofont. Az `electron/` alatti CommonJS-fájlok módosítása újraindítja az Electront.
A fejlesztői profil külön tárolja a beállításokat. Leállítás a Kilépés gombbal vagy Ctrl+C-vel.


## LG webOS távirányító

Kapcsold be a TV-t ugyanazon az otthoni hálózaton. A TV távirányító fül megnyitásakor a kliens SSDP és mDNS (AirPlay, Google Cast) segítségével keres LG tévéket. Válassz a listából, majd engedélyezd a hozzáférést a TV-n. Az Újrakeresés megismétli a keresést. Ha üres a lista, ellenőrizd a helyi hálózati hozzáférést és a TV mobilvezérlési beállításait.

A párosítás a 3001-es titkosított porton történik. A program helyi profilonként menti a TV adatait, az első tanúsítványt és a párosítási kulcsot. A mentett eszközök kikapcsolva is láthatók. Ha a TV megadja a MAC-címét, a Bekapcsolás gomb Wake-on-LAN csomagot küld. A hálózati ébresztést a TV-n is engedélyezni kell. Az elküldés nem igazolja a bekapcsolást.

## Média és képernyőtükrözés

A TV távirányító fülön válassz és párosíts egy LG tévét. A Média fülön a fájlválasztó jóváhagyásával azonnal elindul a megosztás. A TV böngészője nyitja meg a helyi lejátszót. Ha az automatikus lejátszás tiltott, a távirányítóval indítsd el a fájlt. A böngészőnek támogatnia kell az eredeti formátumot és kodeket, nincs átkódolás.

Csak megbízható otthoni hálózaton használd. A kliens egy véletlen útvonalú, titkosítatlan HTTP-címen, a kiválasztott TV IP-címére korlátozva szolgálja ki a fájlt. A PC tűzfala akadályozhatja a letöltést. Az ablak elrejtésekor a megosztás folytatódik. A Leállítás gomb, a kliens újratöltése, a kilépés vagy a négyórás időkorlát lezárja a kapcsolatot. A TV már betöltött tartalma ettől még látható maradhat.

A teljes képernyő és a hang tükrözéséhez Windows alatt a Média fülön nyisd meg a kijelzőválasztót, vagy nyomd meg a Win + K billentyűket. A célkijelzőt a Windows paneljén kell kiválasztani. A gépnek és a tévének támogatnia kell a vezeték nélküli kijelző funkciót. A Tükrözés leállítása gomb közvetlenül lekapcsolja az egyetlen aktív Miracast-kijelzőt, ha marad másik aktív kijelző. Több vezeték nélküli kijelző vagy sikertelen leválasztás esetén használd a Win + K panelt.
