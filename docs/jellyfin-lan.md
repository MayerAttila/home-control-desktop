# Jellyfin on a separate LAN host

For standalone desktop mode, place a file called `jellyfin-url.txt` in Electron's userData directory and restart the app. In Windows development mode this is `%APPDATA%\home-voice-control-desktop-dev`. Use a single private IPv4 HTTP origin, for example `http://10.1.2.3:8096`. Use this only on a trusted LAN. HTTP traffic is unencrypted.

The local Media worker uses this origin for authentication, playback, web links and webOS connection checks. Each server has its own encrypted desktop session file. Link the profile with Quick Connect on first use. On the TV, confirm the new address in the native client and enable automatic connection.

Without the file the app uses the original local Jellyfin instance. Managed API mode uses the server configuration instead. Standalone mode reads disk usage from the Jellyfin storage API for authorized profiles and totals indexed video and audio files. Remote imports require the managed Media service. Local moves are blocked to avoid changing the old library.