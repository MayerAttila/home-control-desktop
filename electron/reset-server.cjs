const http = require("node:http");
const { randomBytes } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
function createResetServer(api) {
  const page = readFileSync(path.join(__dirname, "reset.html"), "utf8");
  return http.createServer({ requestTimeout: 10000 }, async (req, res) => {
    const host = "127.0.0.1:" + req.socket.localPort;
    const nonce = randomBytes(18).toString("base64");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'nonce-" +
        nonce +
        "'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
    );
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const reject = () => res.writeHead(403).end();
    if (req.headers.host !== host || req.url !== "/reset") return reject();
    if (req.method === "GET")
      return res
        .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        .end(page.replace("NONCE_VALUE", nonce));
    if (
      req.method !== "POST" ||
      req.headers.origin !== "http://" + host ||
      req.headers["content-type"] !== "application/json" ||
      !(Number(req.headers["content-length"]) <= 4096)
    )
      return reject();
    res.setHeader("Content-Type", "application/json");
    try {
      const chunks = [];
      for await (const b of req) chunks.push(b);
      const { name, code, password } = JSON.parse(
        Buffer.concat(chunks).toString(),
      );
      if (
        ![name, code, password].every((v) => typeof v === "string") ||
        !name ||
        !code
      )
        return reject();
      const result = await api.request("identity", {
        op: "reset",
        name,
        code,
        password,
      });
      res.end(
        JSON.stringify(result.ok ? { ok: true } : { error: result.error }),
      );
    } catch {
      res
        .writeHead(503)
        .end(JSON.stringify({ error: "A Jetson nem érhető el." }));
    }
  });
}
let ready;
function start(api) {
  if (!ready)
    ready = new Promise((resolve) => {
      const server = createResetServer(api);
      server.on("error", () => {
        ready = null;
        resolve(false);
      });
      server.listen(15371, "127.0.0.1", () => resolve(true));
      server.unref();
    });
  return ready;
}
module.exports = { start, createResetServer };
