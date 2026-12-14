const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("pets", {
  onState: (fn) => ipcRenderer.on("state", (_e, rec) => fn(rec)),
  onPlay: (fn) => ipcRenderer.on("play", (_e, p) => fn(p)), // playful pets: { on, pose, face, say }
  onLeave: (fn) => ipcRenderer.on("leave", () => fn()),
  onCables: (fn) => ipcRenderer.on("cables", (_e, list) => fn(list)),
  drag: (phase, x, y) => ipcRenderer.send("drag", { phase, x, y }),
  shape: (rects) => ipcRenderer.send("shape", rects),
  socket: (rect) => ipcRenderer.send("socket", rect),
  menu: () => ipcRenderer.send("menu"),
  focus: () => ipcRenderer.send("focus"),
  hover: () => ipcRenderer.send("hover"), // the mouse is on a pet: an open bundle stays open
  act: (what) => ipcRenderer.send("act", what), // the hover card's buttons: open, logs, stop
  // reply: { behavior: "allow" | "deny" } for a permission, { answer: "<option>" } for a question
  answer: (id, reply) => ipcRenderer.send("answer", { id, ...reply }),
  files: () => ipcRenderer.send("files"), // the menu of files this session changed
  say: () => ipcRenderer.send("say"), // speak "<session> needs you"
  // the app's own windows
  days: () => ipcRenderer.invoke("days"),
  day: (date) => ipcRenderer.invoke("day", date),
  done: (date) => ipcRenderer.invoke("done", date), // what background sessions finished that day
  doneCopy: (date) => ipcRenderer.invoke("done-copy", date),
  openLink: (url) => ipcRenderer.send("open-link", url), // a pull request, in the browser
  onAsk: (fn) => ipcRenderer.on("ask", (_e, ask) => fn(ask)),
  askReply: (id, reply) => ipcRenderer.send("ask-reply", { id, reply }),
  phone: (what, data) => ipcRenderer.invoke("phone", what, data),
  launch: (what, data) => ipcRenderer.invoke("launch", what, data), // the New Claude session window
});
