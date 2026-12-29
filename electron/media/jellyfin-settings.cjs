const fs = require("node:fs");
const path = require("node:path");
const { isIPv4 } = require("node:net");
const { createHash } = require("node:crypto");

function settings(dir) {
  let text;
  try {
    text = fs.readFileSync(path.join(dir, "jellyfin-url.txt"), "utf8").trim();
  } catch (e) {
    if (e.code === "ENOENT") return { vault: "jellyfin-session.bin" };
    throw e;
  }
  const url = new URL(text);
  if (
    url.protocol !== "http:" ||
    !isIPv4(url.hostname) ||
    !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw Error("Érvénytelen helyi Jellyfin-szervercím.");
  const key = createHash("sha256").update(url.origin).digest("hex");
  return { serverUrl: url.origin, vault: "jellyfin-session-" + key + ".bin" };
}
module.exports = settings;
