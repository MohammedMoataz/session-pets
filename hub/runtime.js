// Stand-in for the claude.ai artifact runtime when the hub page is served by hub/server.js.
// It offers the three parts the page uses, backed by the local server:
//   use('db')        collection(name).onSnapshot(cb, err) / .doc(id).set(data) / .doc(id).delete()
//   use('assets')    upload(file) -> { id, contentType }   (pictures, served back at /_blob/<id>)
//   use('downloads') save({ filename, data })               (written to ~/Downloads)
// On claude.ai the real runtime exists and this does nothing.
(() => {
  if (window.claude) return;
  document.documentElement.classList.add("local");
  const H = { "X-Pets": "1" };
  const call = async (method, url, body, type) => {
    const headers = { ...H };
    if (type) headers["Content-Type"] = type;
    let r;
    try {
      r = await fetch(url, { method, headers, body });
    } catch {
      throw { code: "unavailable" };
    }
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw { code: out.code || "http-" + r.status };
    return out;
  };
  const watchers = new Map(); // collection name -> Set of refresh functions
  const refresh = (name) => (watchers.get(name) || []).forEach((f) => f());

  const collection = (name) => ({
    doc: (id) => ({
      set: async (data) => {
        await call("PUT", `/api/${name}/${encodeURIComponent(id)}`, JSON.stringify(data), "application/json");
        refresh(name);
      },
      delete: async () => {
        await call("DELETE", `/api/${name}/${encodeURIComponent(id)}`);
        refresh(name);
      },
    }),
    onSnapshot(cb, onError) {
      let last = null, stopped = false, loaded = false, timer = 0;
      const tick = async () => {
        clearTimeout(timer);
        if (stopped) return;
        try {
          const r = await fetch("/api/" + name, { cache: "no-store" });
          if (!r.ok) throw { code: "http-" + r.status };
          const text = await r.text();
          loaded = true;
          if (text !== last) {
            last = text;
            const docs = JSON.parse(text).map((d) => ({ id: d.id, data: () => d.data }));
            cb({ docs, metadata: { fromCache: false } });
          }
        } catch (e) {
          // The first failure is reported (the page then keeps its own copy); later ones are retried quietly.
          if (!loaded && onError) {
            onError(e && e.code ? e : { code: "unavailable" });
            return;
          }
        }
        timer = setTimeout(tick, 2000); // picks up changes from the desktop app and other tabs
      };
      if (!watchers.has(name)) watchers.set(name, new Set());
      watchers.get(name).add(tick);
      tick();
      return () => {
        stopped = true;
        clearTimeout(timer);
        watchers.get(name).delete(tick);
      };
    },
  });

  const parts = {
    db: { collection },
    assets: {
      upload: (file) => call("POST", "/assets", file, file.type),
    },
    downloads: {
      save: ({ filename, data }) => call("POST", "/downloads?filename=" + encodeURIComponent(filename), data, "application/octet-stream"),
    },
  };
  window.claude = { use: async (name) => parts[name] || null };
})();
