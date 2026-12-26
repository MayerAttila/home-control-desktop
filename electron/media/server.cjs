const http = require("node:http");
const { randomBytes } = require("node:crypto");
const { open } = require("node:fs/promises");
const path = require("node:path");
const { pipeline } = require("node:stream");
const types = {
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
async function share(file, host, peer) {
  const mime = types[path.extname(file).slice(1).toLowerCase()];
  if (!mime) throw Error("format");
  const handle = await open(file, "r");
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || !stat.size) throw Error("file");
    const size = stat.size;
    const token = "/" + randomBytes(24).toString("hex") + "/";
    const tag = mime.startsWith("image") ? "img" : mime.split("/")[0];
    const html =
      '<!doctype html><meta charset="utf-8"><title>Home Control</title><style>body{background:black;margin:0;display:grid;place-items:center;height:100vh}video,img{width:100%;height:100%;object-fit:contain;max-height:100vh}audio{width:75vw}</style><' +
      tag +
      ' src="file" controls autoplay playsinline></' +
      tag +
      ">";
    let fetched = false,
      closed = false;
    const server = http.createServer((req, res) => {
      const fail = (code) => {
        res.writeHead(code);
        res.end();
      };
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("X-Content-Type-Options", "nosniff");
      if (
        req.socket.remoteAddress !== peer ||
        !["GET", "HEAD"].includes(req.method)
      )
        return fail(403);
      if (req.url === token) {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        return res.end(html);
      }
      if (req.url !== token + "file") return fail(404);
      let start = 0,
        end = size - 1;
      const range = req.headers.range;
      if (range !== undefined) {
        const m = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (m?.[1]) {
          start = Number(m[1]);
          if (m[2]) end = Math.min(end, Number(m[2]));
        } else if (m?.[2]) start = Math.max(0, size - Number(m[2]));
        else start = size;
        if (start > end) {
          res.setHeader("Content-Range", "bytes */" + size);
          return fail(416);
        }
        res.setHeader(
          "Content-Range",
          "bytes " + start + "-" + end + "/" + size,
        );
      }
      res.writeHead(range ? 206 : 200, {
        "Content-Type": mime,
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
      });
      if (req.method === "HEAD") return res.end();
      fetched = true;
      pipeline(
        handle.createReadStream({ start, end, autoClose: false }),
        res,
        () => {},
      );
    });
    await new Promise((ok, fail) => {
      server.once("error", fail);
      server.listen(0, host, ok);
    });
    function stop() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      server.close();
      server.closeAllConnections();
      void handle.close();
    }
    const timer = setTimeout(stop, 4 * 3600000);
    return {
      url: "http://" + host + ":" + server.address().port + token,
      stop,
      status: () => ({ active: !closed, fetched }),
    };
  } catch (e) {
    await handle.close();
    throw e;
  }
}
module.exports = { share, types };
