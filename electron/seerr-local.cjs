// Browser bridge to Seerr on the Jetson. Seerr retains its own login.
const http = require("node:http");
const host = "127.0.0.1:15055",
  origin = "http://" + host;
let listening;
module.exports = function connect(send) {
  if (listening) return listening;
  listening = new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      if (
        req.headers.host !== host ||
        (req.headers.origin && req.headers.origin !== origin) ||
        ["cross-site", "same-site"].includes(req.headers["sec-fetch-site"]) ||
        !req.url.startsWith("/") ||
        req.url.startsWith("//") ||
        !["GET", "POST", "PUT", "PATCH", "DELETE"].includes(req.method)
      ) {
        res.writeHead(403).end();
        return;
      }
      try {
        const parts = [];
        let size = 0;
        for await (const part of req) {
          size += part.length;
          if (size > 2097152) {
            res.writeHead(413).end();
            return;
          }
          parts.push(part);
        }
        const headers = {};
        for (const k of [
          "accept",
          "content-type",
          "accept-language",
          "cookie",
          "x-csrf-token",
        ])
          if (req.headers[k]) headers[k] = req.headers[k];
        const r = await send(
          "media/seerr" + req.url,
          req.method,
          size ? Buffer.concat(parts) : undefined,
          headers,
          55000,
        );
        for (const k of [
          "content-type",
          "location",
          "set-cookie",
          "content-security-policy",
        ])
          if (r.headers[k]) res.setHeader(k, r.headers[k]);
        res.writeHead(r.status).end(r.bytes);
      } catch {
        res.writeHead(502).end();
      }
    });
    server.once("error", (err) => {
      listening = null;
      reject(err);
    });
    server.listen(15055, "127.0.0.1", () => {
      server.unref();
      resolve(origin);
    });
  });
  return listening;
};
