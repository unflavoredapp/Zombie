// What a page of the app may ask of it: the launcher everything, the game to be closed
const { contextBridge, ipcRenderer } = require('electron');
if (location.protocol === 'file:') {
  contextBridge.exposeInMainWorld('launcher', {
    ...Object.fromEntries(['launch', 'check', 'again', 'min', 'quit', 'log'].map((k) => [k, () => ipcRenderer.send(k)])),
    options: (o) => ipcRenderer.send('options', { fullscreen: !!o.fullscreen }),
    about: () => ipcRenderer.invoke('about'),
    on: (what, f) => ['stage', 'bar', 'ready', 'failed'].includes(what) && ipcRenderer.on(what, (_, v) => f(v)),
  });
} else contextBridge.exposeInMainWorld('oneshot', { quit: () => ipcRenderer.send('quit') });
