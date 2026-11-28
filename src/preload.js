// Puntea dintre pagina animăluțului și procesul principal.
// Pagina primește doar funcțiile de aici, nu tot Node.js.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pet', {
  config: () => ipcRenderer.invoke('pet:config'),
  geometry: () => ipcRenderer.invoke('pet:geometry'),
  move: (x, y) => ipcRenderer.send('pet:move', x, y),
  setIgnoreMouse: ignore => ipcRenderer.send('pet:ignore-mouse', ignore),
  dragStart: () => ipcRenderer.send('pet:drag-start'),
  dragEnd: () => ipcRenderer.invoke('pet:drag-end'),
  showMenu: () => ipcRenderer.send('pet:menu'),
  onConfig: cb => ipcRenderer.on('pet:config', (_e, cfg) => cb(cfg)),
  settings: () => ipcRenderer.invoke('pet:settings'),
  onSettings: cb => ipcRenderer.on('pet:settings', (_e, s) => cb(s)),
  onCommand: cb => ipcRenderer.on('pet:command', (_e, cmd, data) => cb(cmd, data)),
  // mingea
  cursor: () => ipcRenderer.invoke('pet:cursor'),
  throwBall: (x, y, dir) => ipcRenderer.send('ball:throw', x, y, dir),
  pickBall: () => ipcRenderer.send('ball:pick'),
  onBallFrame: cb => ipcRenderer.on('ball:frame', (_e, name) => cb(name)),
});
