const connectApi = () => require("../paired-api.cjs").required();
module.exports = function direct(jellyfin, files, connect = connectApi) {
  const adapter = {
    async request(action, p) {
      if (action !== "libraryUpload") return jellyfin.request(action, p);
      if (["preview", "begin", "finish"].includes(p.op)) {
        const access = await jellyfin.request("importAccess");
        if (!access?.allowed || access.owner !== p.owner)
          throw Error(access?.error || "Jellyfin-adminisztrátor szükséges.");
      }
      return connect().request("media/import", p);
    },
  };
  const transfer = require("./upload-client.cjs")(adapter, files);
  return async (...args) => {
    const result = await transfer.transfer(...args);
    if (result.finished?.length) {
      const refresh = await jellyfin.request("refresh").catch(() => null);
      if (!refresh?.ok) {
        result.message += " A Jellyfin beolvasását indítsd el kézzel.";
        result.retained = true;
      }
    }
    return result;
  };
};
