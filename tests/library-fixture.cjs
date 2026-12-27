const film = {
  title: "Tesztfilm",
  type: "Movie",
  genres: ["Dráma"],
  minutes: 90,
  year: 2025,
  rating: 8,
  overview: "Próba leírás",
  id: "a".repeat(32),
};
module.exports = (action) => {
  if (action === "profile") return { name: "Teszt" };
  if (action === "storage")
    return {
      folders: [
        { type: "movies", name: "Filmek", location: "C:/Movies", bytes: 1024 },
      ],
      disks: [{ drive: "C:/", total: 1024 ** 3, free: 1024 ** 2, used: 1024 }],
    };
  if (action === "browse")
    return {
      items: [
        film,
        { ...film, type: "Series", title: "Tesztsorozat", id: "b".repeat(32) },
      ],
      resume: [{ ...film, position: 30e7, progress: 15 }],
    };
  if (action === "pick")
    return {
      choice: {
        type: "movies",
        file: "Teszt.mp4",
        title: "Teszt",
        bytes: 4096,
        key: "demo",
      },
    };
  return {};
};
