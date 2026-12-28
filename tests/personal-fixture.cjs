module.exports = (handler) => {
  const personal = require("../../../services/media/jellyfin/personal.cjs")(
    require("electron").app.getPath("userData"),
    (q) => handler(null, "discover", q),
  );
  return (e, a, p) => {
    if (a === "profile")
      return {
        active: "test",
        name: "Test",
        profiles: [{ id: "test", name: "Test" }],
      };
    if (a === "personal")
      return personal(
        "test",
        p,
        async () => (await handler(e, "discoverIds", {}))?.ids || [],
      );
    return handler(e, a, p);
  };
};
