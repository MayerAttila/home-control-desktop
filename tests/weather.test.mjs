import test from "node:test";
import assert from "node:assert/strict";
import weather from "../electron/weather.cjs";
test("Weather sends rounded coordinates and no place name", async () => {
  const data = await weather(
    "current",
    { lat: 47.50123, lon: 19.04567, name: "test" },
    async (url, p) => {
      assert.equal(p.latitude, 47.5);
      assert.equal(p.longitude, 19.05);
      assert.equal(p.name, undefined);
      return {
        current: {
          temperature_2m: -2.3,
          is_day: 0,
          relative_humidity_2m: 78,
          wind_speed_10m: 5.7,
          weather_code: 71,
        },
      };
    },
  );
  assert.equal(data.temp, -2);
  assert.equal(data.wind, 6);
});
test("Reject invalid coordinates and incomplete results", async () => {
  await assert.rejects(
    weather("current", { lat: 91, lon: 2 }),
    /Invalid location/,
  );
  await assert.rejects(
    weather("current", { lat: 40, lon: 2 }, async () => ({ current: {} })),
    /Missing observation/,
  );
  assert.deepEqual(await weather("search", "nothing", async () => ({})), []);
});
