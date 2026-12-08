const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("pets", {
  onState: (fn) => ipcRenderer.on("state", (_e, rec) => fn(rec)),
  onLeave: (fn) => ipcRenderer.on("leave", () => fn()),
  onCables: (fn) => ipcRenderer.on("cables", (_e, list) => fn(list)),
  drag: (phase, x, y) => ipcRenderer.send("drag", { phase, x, y }),
  shape: (rects) => ipcRenderer.send("shape", rects),
  socket: (rect) => ipcRenderer.send("socket", rect),
  menu: () => ipcRenderer.send("menu"),
  focus: () => ipcRenderer.send("focus"),
  // reply: { behavior: "allow" | "deny" } for a permission, { answer: "<option>" } for a question
  answer: (id, reply) => ipcRenderer.send("answer", { id, ...reply }),
  files: () => ipcRenderer.send("files"), // the menu of files this session changed
  say: () => ipcRenderer.send("say"), // speak "<session> needs you"
  // the app's own windows
  days: () => ipcRenderer.invoke("days"),
  day: (date) => ipcRenderer.invoke("day", date),
  onAsk: (fn) => ipcRenderer.on("ask", (_e, ask) => fn(ask)),
  askReply: (id, reply) => ipcRenderer.send("ask-reply", { id, reply }),
  phone: (what, data) => ipcRenderer.invoke("phone", what, data),
});
