// Main process only. The local pairing directory is private to the Windows user.
const fs = require("node:fs");
const path = require("node:path");
const https = require("node:https");
const { isIPv4 } = require("node:net");

const routes = new Set(["monitor/status", "media/targets"]);
function create(dir) {
  if (!dir || !fs.existsSync(dir)) return null;
  const read = (name) => fs.readFileSync(path.join(dir, name), "utf8").trim();
  async function request(route, body) {
    if (!routes.has(route) || body !== undefined)
      throw Error("Csak állapotlekérdezés engedélyezett.");
    try {
      const hostname = read("host"),
        token = read("token");
      if (!isIPv4(hostname) || !/^[a-f0-9]{64}$/.test(token)) throw Error();
      const raw = await new Promise((resolve, reject) => {
        const req = https.get(
          {
            hostname,
            port: 8780,
            path: "/api/v1/" + route,
            agent: false,
            ca: read("server.crt"),
            cert: read("client.crt"),
            key: read("client.key"),
            rejectUnauthorized: true,
            signal: AbortSignal.timeout(10000),
            headers: { Authorization: "Bearer " + token },
          },
          (res) => {
            res.on("error", reject);
            if (res.statusCode !== 200) {
              res.resume();
              reject(Error());
              return;
            }
            let text = "";
            res.setEncoding("utf8");
            res.on("data", (chunk) => {
              text += chunk;
              if (text.length > 65536) res.destroy(Error());
            });
            res.on("end", () => resolve(text));
          },
        );
        req.on("error", reject);
      });
      const result = JSON.parse(raw);
      if (
        route === "media/targets"
          ? !Array.isArray(result?.targets)
          : result?.version !== 1
      )
        throw Error();
      return result;
    } catch {
      throw Error(
        "A Jetson HTTPS API nem érhető el. Ellenőrizd a kapcsolatot és a párosítást.",
      );
    }
  }
  return { configured: true, request };
}

function paired() {
  const root = process.env.LOCALAPPDATA;
  return create(root && path.join(root, "HomeControl", "JetsonApi"));
}

function hybrid(legacy, api = paired()) {
  if (!api) return legacy;
  return {
    ...legacy,
    request(route, body) {
      return (routes.has(route) ? api : legacy).request(route, body);
    },
  };
}
module.exports = { create, paired, hybrid };
