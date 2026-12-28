module.exports = (api = require("./api-client.cjs").client) => {
  return async (action, input = {}) => {
    if (!api.configured)
      return {
        offline: true,
        ...(action === "list"
          ? {}
          : { error: "A kapcsolódáshoz állítsd be a HC_API_TOKEN kulcsot." }),
      };
    try {
      if (action === "list" || action === "connect") {
        const { items } = await api.request("media/transfers");
        if (!Array.isArray(items)) throw Error("Hibás letöltési lista.");
        return { items };
      }
      if (action === "add") {
        const { bytes, folder } = input;
        if (
          !["movies", "series"].includes(folder) ||
          !(bytes instanceof ArrayBuffer) ||
          bytes.byteLength > 10485760 ||
          new Uint8Array(bytes)[0] !== 100
        )
          throw Error("Érvénytelen torrentfájl.");
        await api.request("media/uploads/" + folder, bytes);
      } else if (
        ["stop", "start"].includes(action) &&
        typeof input.hash === "string" &&
        /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(input.hash)
      ) {
        await api.request("media/transfers/control", {
          id: input.hash.toLowerCase(),
          action,
        });
      } else throw Error("Érvénytelen művelet.");
      return { ok: true };
    } catch (e) {
      return { error: e.message };
    }
  };
};
