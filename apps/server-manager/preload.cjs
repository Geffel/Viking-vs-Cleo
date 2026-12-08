const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('manager', {
  invoke: async (action, payload) => {
    const result = await ipcRenderer.invoke('manager:invoke', action, payload);
    if (!result.ok) throw new Error(result.error);
    return result.value;
  },
  subscribe: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('manager:event', listener);
    return () => ipcRenderer.removeListener('manager:event', listener);
  },
});
