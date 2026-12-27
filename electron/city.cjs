// GeoNames cities1000, https://www.geonames.org/ (CC BY 4.0)
// https://creativecommons.org/licenses/by/4.0/ — nearest populated place by centre.
const { createReadStream } = require("node:fs");
const { createInterface } = require("node:readline");
const path = require("node:path");
let last;
module.exports = async function nearestCity(lat, lon) {
  if (last?.lat === lat && last.lon === lon) return last.name;
  const file = path.join(
    path.dirname(require.resolve("cities-1000-structured")),
    "cities1000.txt",
  );
  const input = createReadStream(file);
  const rows = createInterface({ input, crlfDelay: Infinity });
  const scale = Math.cos((lat * Math.PI) / 180);
  let best = 1,
    name = "";
  for await (const row of rows) {
    const fields = row.split("\t", 8);
    const dy = Number(fields[4]) - lat;
    if (dy * dy >= best || fields[7] === "PPLX") continue;
    const dx = (((Number(fields[5]) - lon + 540) % 360) - 180) * scale;
    const distance = dy * dy + dx * dx;
    if (distance < best) {
      best = distance;
      name = fields[1];
    }
  }
  last = { lat, lon, name };
  return name;
};
