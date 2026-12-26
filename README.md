# Hangvezérlés

Önálló Electron-kliens Windowsra és Linuxra. Node.js 24 vagy 26 és npm szükséges.

- Első telepítés új gépen: `npm ci`
- Indítás: `npm start`
- Fordítás és jelszintteszt: `npm test`
- Ablakpróba mesterséges hangforrással: `npm run test:electron`
- Csomagolás az aktuális rendszerre: `npm run package`

A mikrofon minden indításkor ki van kapcsolva. Ha a bemeneti eszközök neve nem látszik, először kapcsold be, majd állítsd le az alapértelmezett mikrofont. A helyiség és a bemenet kiválasztása helyben megmarad.

Az X elrejti az ablakot. A tálca menüjéből visszanyithatod, leállíthatod a mikrofont vagy kiléphetsz. Tálca nélkül indítsd újra ugyanazt a programot az ablak visszahívásához.

A kijelzés a pillanatnyi jel effektív értékéből számított relatív skála. Nincs hangrögzítés, hálózati hangtovábbítás vagy beszédfelismerés.

## Fejlesztés

Indítás a projekt mappájából: `npm run dev`. A Vite csak helyben fut (127.0.0.1, az első szabad port 5173-tól).
A Tailwind osztályokat a JSX-ben szerkeszd. Mentéskor a nézet automatikusan frissül.
A TSX teljes újratöltése leállítja a mikrofont. A main.cjs és preload.cjs módosítása újraindítja az Electront.
A fejlesztői profil külön tárolja a beállításokat. Leállítás a Kilépés gombbal vagy Ctrl+C-vel.


## LG webOS távirányító

Kapcsold be a TV-t ugyanazon az otthoni hálózaton. A TV távirányító fül megnyitásakor a kliens SSDP és mDNS (AirPlay, Google Cast) segítségével keres LG tévéket. Válassz a listából, majd engedélyezd a hozzáférést a TV-n. Az Újrakeresés megismétli a keresést. Ha üres a lista, ellenőrizd a helyi hálózati hozzáférést és a TV mobilvezérlési beállításait.

A párosítás a 3001-es titkosított porton történik. A program helyi profilonként menti a TV adatait, az első tanúsítványt és a párosítási kulcsot. A mentett eszközök kikapcsolva is láthatók. Ha a TV megadja a MAC-címét, a Bekapcsolás gomb Wake-on-LAN csomagot küld. A hálózati ébresztést a TV-n is engedélyezni kell. Az elküldés nem igazolja a bekapcsolást.

