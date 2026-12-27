const { promisify } = require("node:util");
const exec = promisify(require("node:child_process").execFile);
const path = require("node:path");
async function locate() {
  if (process.platform !== "win32") throw Error("Windows only");
  const script = `
 Add-Type -AssemblyName System.Runtime.WindowsRuntime
 $geo=[Windows.Devices.Geolocation.Geolocator,Windows.Devices.Geolocation,ContentType=WindowsRuntime]::new()
 $pos=[Windows.Devices.Geolocation.Geoposition,Windows.Devices.Geolocation,ContentType=WindowsRuntime]
 $task=([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {$_.Name -eq "AsTask" -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetGenericArguments().Count -eq 1} | Select-Object -First 1).MakeGenericMethod($pos)
 $op=$geo.GetGeopositionAsync([timespan]::FromMinutes(10),[timespan]::FromSeconds(8))
 $point=$task.Invoke($null,@($op)).GetAwaiter().GetResult().Coordinate.Point.Position
 if($null -eq $point){exit 1}
 @{lat=[Math]::Round($point.Latitude,2);lon=[Math]::Round($point.Longitude,2)} | ConvertTo-Json -Compress
 `;
  const { stdout } = await exec(
    path.join(
      process.env.SystemRoot,
      "System32",
      "WindowsPowerShell",
      "v1.0",
      "powershell.exe",
    ),
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { windowsHide: true, timeout: 16000 },
  );
  const point = JSON.parse(stdout.trim());
  const name = await require("./city.cjs")(point.lat, point.lon).catch(
    () => "",
  );
  return { ...point, name: name || "Jelenlegi hely" };
}
async function request(base, params) {
  const r = await fetch(base + "?" + new URLSearchParams(params), {
    signal: AbortSignal.timeout(9000),
    redirect: "error",
  });
  if (!r.ok) throw Error("Weather API");
  return r.json();
}
function coords(lat, lon) {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  )
    throw Error("Invalid location");
  return { lat: +lat.toFixed(2), lon: +lon.toFixed(2) };
}
async function weather(action, input, get = request) {
  if (action === "locate") {
    try {
      return await locate();
    } catch (e) {
      if (input !== true) throw e;
      const p = await get("https://ipwho.is/", {
        fields: "success,city,latitude,longitude",
      });
      if (!p.success || !p.city) throw Error("Location unavailable");
      return {
        ...coords(p.latitude, p.longitude),
        name: p.city,
      };
    }
  }
  if (action === "search") {
    if (
      typeof input !== "string" ||
      input.trim().length < 2 ||
      input.length > 80
    )
      throw Error("Invalid query");
    const data = await get("https://geocoding-api.open-meteo.com/v1/search", {
      name: input.trim(),
      count: 5,
      language: "hu",
    });
    return (data.results ?? []).map((p) => ({
      ...coords(p.latitude, p.longitude),
      name: p.name,
      region: [p.admin1, p.country].filter(Boolean).join(", "),
    }));
  }
  if (action !== "current") throw Error("Invalid action");
  const { lat, lon } = coords(input.lat, input.lon);
  const { current: c } = await get("https://api.open-meteo.com/v1/forecast", {
    latitude: lat,
    longitude: lon,
    current:
      "temperature_2m,weather_code,is_day,wind_speed_10m,relative_humidity_2m",
  });
  if (
    ![
      c.temperature_2m,
      c.weather_code,
      c.wind_speed_10m,
      c.relative_humidity_2m,
      c.is_day,
    ].every(Number.isFinite)
  )
    throw Error("Missing observation");
  return {
    temp: Math.round(c.temperature_2m),
    code: c.weather_code,
    day: !!c.is_day,
    wind: Math.round(c.wind_speed_10m),
    humidity: c.relative_humidity_2m,
  };
}
module.exports = weather;
