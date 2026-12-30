# Jellyfin on a separate LAN host

For standalone desktop mode, place a file called `jellyfin-url.txt` in Electron's userData directory and restart the app. In Windows development mode this is `%APPDATA%\home-voice-control-desktop-dev`. Use a single private IPv4 HTTP origin, for example `http://10.1.2.3:8096`. Use this only on a trusted LAN. HTTP traffic is unencrypted.

The local Media worker uses this origin for authentication, playback, web links and webOS connection checks. Each server has its own encrypted desktop session file. Link the profile with Quick Connect on first use. On the TV, confirm the new address in the native client and enable automatic connection.

Without the file the app uses the original local Jellyfin instance. Managed API mode uses the server configuration instead. Standalone mode reads disk usage from the Jellyfin storage API for authorized profiles and totals indexed video and audio files. Remote imports use the managed Media service or the optional SSH transport below. Local moves are blocked to avoid changing the old library.
## Direct import over SSH

The standalone client can use the existing OpenSSH alias `jetson` with key authentication and a verified host key. It requires the same Jellyfin host, a Jellyfin administrator and write access to the media disk. The worker runs on demand, with no extra TCP listener.

From the parent repository run:

```sh
ssh jetson 'umask 077; mkdir -p ~/.local/share/home-control/import'
cd services/media/jellyfin
scp ssh-import.cjs uploads.cjs importer.cjs batch.cjs jetson:.local/share/home-control/import/
```

The Jetson needs Node.js, findmnt, and /etc/home-control-media.env with MEDIA_MOUNT=/mnt/media and MEDIA_UUID matching the mounted filesystem and /mnt/media/home-control/.home-control-volume. Map movies, series and music under that directory into Jellyfin as /data/movies, /data/series and /data/music.

Copy the exact Jellyfin origin from `jellyfin-url.txt` into `jetson-import.txt` alongside it and restart the client. Remove the latter to return to read-only LAN mode. Keep the desktop app running until the upload finishes. The source files stay on the PC. A failed transfer can be retried from the preview for the remaining files.
