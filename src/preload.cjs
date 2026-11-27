const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, value) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('desktop', {
  openScript: () => ipcRenderer.invoke('script:open'),
  saveScript: (script) => ipcRenderer.invoke('script:save', script),
  togglePresenter: () => ipcRenderer.invoke('presenter:toggle'),
  toggleOverlay: () => ipcRenderer.invoke('overlay:toggle'),
  setClickThrough: (enabled) => ipcRenderer.send('overlay:click-through', enabled),
  closeDisplay: () => ipcRenderer.send('display:close'),
  publishView: (view) => ipcRenderer.send('display:state', view),
  requestView: () => ipcRenderer.send('display:ready'),
  sendCommand: (command) => ipcRenderer.send('display:command', command),
  onView: (callback) => subscribe('display:state', callback),
  onCommand: (callback) => subscribe('display:command', callback),
  onPresenterStatus: (callback) => subscribe('presenter:status', callback),
  onOverlayStatus: (callback) => subscribe('overlay:status', callback),
});
