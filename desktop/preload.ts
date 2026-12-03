import { contextBridge, ipcRenderer } from "electron";
import type { API } from "../src/shared";
const api: API = {
  call: (action, args) => ipcRenderer.invoke("dex:call", action, args),
  listen(fn) {
    const handler = (_: unknown, event: Parameters<typeof fn>[0]) => fn(event);
    ipcRenderer.on("dex:event", handler);
    return () => ipcRenderer.off("dex:event", handler);
  },
};
contextBridge.exposeInMainWorld("dex", api);
