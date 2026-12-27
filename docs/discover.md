# Felfedezés

A Felfedezés tíz mintacímmel és helyi illusztrációkkal indul. A Listám gépenként, az alkalmazás profiljában tárolja a mentett címeket. A könyvjelző nem indít letöltést vagy Seerr-kérést. A Jellyfin-jelzéshez lépj be a Média oldalon. Az egyezéshez a Jellyfinben TMDB-azonosító kell, sorozatoknál a jelzés nem garantálja az összes évad meglétét.

## Közvetlen TMDB-kapcsolat

A Felfedezés oldalon válaszd a TMDB csatlakoztatása gombot. A [fiók API-oldalán](https://www.themoviedb.org/settings/api) kapott API Read Access Token vagy v3 API Key a sikeres ellenőrzés után az Electron safeStorage használatával titkosítva kerül a helyi alkalmazásprofilba. A fejlesztői és a normál profil külön tárolja. A TMDB beállításai alatt a kulcs törölhető.

A mentett TMDB-kulcs elsőbbséget kap a Seerr előtt. A keresések közvetlenül a TMDB-hez mennek. A katalógus magyar nyelvű adatokat kér, a filmek premierjeit Magyarországra szűri. A [TMDB-logó forrása](https://commons.wikimedia.org/wiki/File:Tmdb.new.logo.svg) a Wikimedia Commons.

## Seerr alternatíva

A Jetsonon először külön be kell állítani a Seerr szolgáltatást. A desktop a Jetson helyi 5055-ös portjára továbbított SSH-kapcsolatot feltételez. A letöltésekhez használt alagúttal együtt is futtatható.

    ssh -N -L 127.0.0.1:5055:127.0.0.1:5055 FELHASZNALO@JETSON_IP

Ellenőrizd az alagutat, majd a desktop repóban PowerShell 7 alatt indítsd a klienst. A Seerr API-kulcsot kezeld jelszóként, ne tedd a repóba.

    $env:SEERR_API_KEY = Read-Host "Seerr API-kulcs" -MaskInput
    try { npm.cmd run dev } finally { Remove-Item Env:SEERR_API_KEY }

A kliens a [Seerr API](https://github.com/seerr-team/seerr/blob/develop/seerr-api.yml) első találati oldalát kéri magyar nyelven. A borítókat a kliens közvetlenül az image.tmdb.org címről tölti be. Az előzetes a rendszer böngészőjében nyílik meg. A Seerr-kapcsolat hibájánál jelzett mintanézet jelenik meg.
